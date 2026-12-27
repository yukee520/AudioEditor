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
import SegmentedControl from '@/components/SegmentedControl';

type FilePickerNavigation = CompositeNavigationProp<
  NativeStackNavigationProp<RootStackParamList, 'FilePicker'>,
  BottomTabNavigationProp<TabParamList>
>;

type UploadMode = 'song' | 'normalize_only';

interface ExtractedInfo {
  uri: string;
  sizeBytes: number;
  fileName: string;
}

const MODE_OPTIONS: { label: string; value: UploadMode }[] = [
  { label: 'Normalize only', value: 'normalize_only' },
  { label: 'Separate + Review', value: 'song' },
];

const LOUDNESS_OPTIONS = [
  { label: '-16', value: -16 },
  { label: '-14', value: -14 },
  { label: '-12', value: -12 },
];

const COMPRESSION_OPTIONS = [
  { label: 'Off', value: 'off' },
  { label: 'Light', value: 'light' },
  { label: 'Medium', value: 'medium' },
];

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const upsertJob = useJobStore((s) => s.upsertJob);
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [extracted, setExtracted] = useState<ExtractedInfo | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [mode, setMode] = useState<UploadMode>('song');
  const [loudnessTarget, setLoudnessTarget] = useState<number>(-14);
  const [compression, setCompression] = useState<'off' | 'light' | 'medium'>('light');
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
      await startUploadJob(
        jobId,
        extracted.uri.replace('file://', ''),
        extracted.fileName,
        mode,
        loudnessTarget,
        compression,
      );

      upsertJob({
        jobId,
        mergedId: null,
        fileName: selected.name,
        sourceUri: selected.uri,
        mode: mode === 'normalize_only' ? 'voice' : 'song',
        status: mode === 'normalize_only' ? 'normalizing' : 'separating',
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
  }, [compression, extracted, loudnessTarget, mode, navigation, selected, upsertJob]);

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
              <Text className="text-sm font-semibold text-text dark:text-dark-text">Upload mode</Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-1 mb-2">
                {mode === 'normalize_only'
                  ? 'Normalize loudness and apply light mix, no separation or review.'
                  : 'Separate stems, review narration, then mix and normalize.'}
              </Text>
              <SegmentedControl<UploadMode>
                options={MODE_OPTIONS}
                value={mode}
                onChange={setMode}
              />
            </AppCard>

            {mode === 'normalize_only' ? (
              <AppCard className="mb-3">
                <Text className="text-sm font-semibold text-text dark:text-dark-text">Quick settings</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1 mb-2">
                  Loudness target
                </Text>
                <SegmentedControl<number>
                  options={LOUDNESS_OPTIONS}
                  value={loudnessTarget}
                  onChange={setLoudnessTarget}
                />
                <Text className="text-xs text-muted dark:text-dark-muted mt-3 mb-2">
                  Compression
                </Text>
                <SegmentedControl<'off' | 'light' | 'medium'>
                  options={COMPRESSION_OPTIONS}
                  value={compression}
                  onChange={setCompression}
                />
              </AppCard>
            ) : null}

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
