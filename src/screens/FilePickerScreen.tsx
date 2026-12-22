import React, { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { RootStackParamList, TabParamList } from '@/types/navigation';
import type { AudioFile } from '@/types/audio';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import { useJobStore } from '@/store/useJobStore';
import { extractAudioForUpload } from '@/services/audioProcessor';
import { startUploadJob } from '@/services/uploadService';
import { getErrorMessage } from '@/utils/error';
import { formatBytes, formatDuration } from '@/utils/format';
import { generateId } from '@/utils/id';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import AppCard from '@/components/AppCard';
import EmptyState from '@/components/EmptyState';
import AudioFileListItem from '@/components/AudioFileListItem';
import LoadingOverlay from '@/components/LoadingOverlay';

type FilePickerNavigation = CompositeNavigationProp<
  NativeStackNavigationProp<RootStackParamList, 'FilePicker'>,
  BottomTabNavigationProp<TabParamList>
>;

interface ExtractedInfo {
  uri: string;
  sizeBytes: number;
  fileName: string;
}

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const upsertJob = useJobStore((s) => s.upsertJob);
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [extracted, setExtracted] = useState<ExtractedInfo | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const isStartingRef = useRef(false);

  const handlePick = useCallback(async () => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) {
      setSelected(picked[0] ?? null);
      setExtracted(null);
    }
  }, [pickAudioFiles]);

  const handleConvert = useCallback(async () => {
    if (!selected) return;
    setIsExtracting(true);
    try {
      const localId = generateId('job');
      const result = await extractAudioForUpload(selected.uri, localId);
      if (!result.success) {
        throw new Error(result.error ?? 'Conversion failed');
      }
      const RNFS = require('react-native-fs');
      const stat = await RNFS.stat(result.outputUri.replace('file://', ''));
      setExtracted({
        uri: result.outputUri,
        sizeBytes: Number(stat.size),
        fileName: `${localId}.m4a`,
      });
    } catch (e) {
      Alert.alert('Conversion failed', getErrorMessage(e));
    } finally {
      setIsExtracting(false);
    }
  }, [selected]);

  const handleUpload = useCallback(async () => {
    if (!selected || !extracted || isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);
    try {
      const jobId = generateId('job');
      const now = Date.now();
      await startUploadJob(jobId, extracted.uri.replace('file://', ''), extracted.fileName);

      upsertJob({
        jobId,
        mergedId: null,
        fileName: selected.name,
        sourceUri: selected.uri,
        mode: 'song',
        status: 'separating',
        vocalsUrl: null,
        accompanimentUrl: null,
        fullMixUrl: null,
        outputUrl: null,
        autoSpeechRanges: [],
        transcript: [],
        error: null,
        ranges: [],
        createdAt: now,
        updatedAt: now,
      });

      setSelected(null);
      setExtracted(null);
      navigation.navigate('Tabs', { screen: 'Tasks' });
    } catch (e) {
      Alert.alert('Failed to start upload', getErrorMessage(e));
    } finally {
      isStartingRef.current = false;
      setIsStarting(false);
    }
  }, [extracted, navigation, selected, upsertJob]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Upload media" subtitle="Audio or video" onBack={() => navigation.goBack()} />
      <FlatList<AudioFile>
        data={selected ? [selected] : []}
        keyExtractor={(item) => item.id}
        contentContainerClassName="px-4 pt-4 pb-8"
        ListHeaderComponent={() => (
          <View>
            <AppCard className="mb-3">
              <Text className="text-sm font-semibold text-text dark:text-dark-text">How it works</Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-1">
                1. Pick a video or audio file.{'\n'}
                2. Convert to audio on-device.{'\n'}
                3. Upload runs in background (you can close the app).{'\n'}
                4. Review narration when ready.
              </Text>
            </AppCard>
            <AppButton
              label={selected ? 'Pick a different file' : 'Pick audio / video'}
              onPress={() => void handlePick()}
              iconName="folder-open-outline"
              variant="secondary"
              fullWidth
            />
            <Text className="text-sm font-semibold uppercase tracking-wide text-muted dark:text-dark-muted mt-4">Selected media</Text>
          </View>
        )}
        ListEmptyComponent={
          <EmptyState
            iconName="musical-notes-outline"
            title="No media selected"
            description="Pick an audio or video file."
            actionLabel="Pick file"
            onActionPress={() => void handlePick()}
          />
        }
        ListFooterComponent={
          selected ? (
            <View className="pt-4">
              <AppCard className="mb-3">
                <Text className="text-xs text-muted dark:text-dark-muted">Original size</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatBytes(selected.sizeBytes)}</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-2">Duration</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatDuration(selected.durationMs)}</Text>
                {extracted ? (
                  <>
                    <Text className="text-xs text-muted dark:text-dark-muted mt-2">Converted audio</Text>
                    <Text className="text-sm font-medium text-success dark:text-success">
                      {formatBytes(extracted.sizeBytes)} · Ready to upload
                    </Text>
                  </>
                ) : null}
              </AppCard>
              {!extracted ? (
                <AppButton
                  label="Convert to Audio"
                  onPress={() => void handleConvert()}
                  iconName="musical-note-outline"
                  fullWidth
                  size="lg"
                />
              ) : (
                <AppButton
                  label="Upload & Process in Background"
                  onPress={() => void handleUpload()}
                  iconName="cloud-upload-outline"
                  fullWidth
                  size="lg"
                />
              )}
            </View>
          ) : null
        }
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={() => { setSelected(null); setExtracted(null); }} />}
      />
      <LoadingOverlay visible={isPicking || isExtracting || isStarting} message={isExtracting ? 'Converting…' : isStarting ? 'Starting upload…' : 'Opening picker…'} />
    </SafeAreaView>
  );
      }
