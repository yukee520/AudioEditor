import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp } from '@react-navigation/native';
import type { RootStackParamList, TabParamList } from '@/types/navigation';
import type { AudioFile } from '@/types/audio';
import type { JobMode } from '@/api/jobs';
import { useAudioPicker } from '@/hooks/useAudioPicker';
import { separateAudio } from '@/api/tasks';
import { useJobStore } from '@/store/useJobStore';
import { getErrorMessage } from '@/utils/error';
import { formatBytes, formatDuration } from '@/utils/format';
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

const MODE_OPTIONS: { label: string; value: JobMode }[] = [
  { label: 'Song', value: 'song' },
  { label: 'Read / Voice', value: 'voice' },
];

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const upsertJob = useJobStore((s) => s.upsertJob);
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [mode, setMode] = useState<JobMode>('song');
  const [isUploading, setIsUploading] = useState(false);

  const handlePick = useCallback(async () => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) setSelected(picked[0] ?? null);
  }, [pickAudioFiles]);

  const handleUpload = useCallback(async () => {
    if (!selected) return;
    setIsUploading(true);
    try {
      const result = await separateAudio(selected.uri, selected.name, selected.mimeType, mode);
      const now = Date.now();
      upsertJob({
        jobId: result.jobId,
        fileName: selected.name,
        sourceUri: selected.uri,
        mode,
        status: 'queued',
        vocalsUrl: null,
        accompanimentUrl: null,
        fullMixUrl: null,
        outputUrl: null,
        autoSpeechRanges: [],
        error: null,
        ranges: [],
        createdAt: now,
        updatedAt: now,
      });
      setSelected(null);
      navigation.navigate('Tabs', { screen: 'Tasks' });
    } catch (error) {
      Alert.alert('Upload failed', getErrorMessage(error));
    } finally {
      setIsUploading(false);
    }
  }, [mode, navigation, selected, upsertJob]);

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
              <Text className="text-sm font-semibold text-text dark:text-dark-text">Processing mode</Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-1 mb-2">
                {mode === 'song'
                  ? 'Separate stems, suppress breath, review narration, add reverb, normalize.'
                  : 'Normalize voice, denoise and add subtle room tone for reading.'}
              </Text>
              <SegmentedControl<JobMode> options={MODE_OPTIONS} value={mode} onChange={setMode} />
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
            description="Pick an audio or video file to upload."
            actionLabel="Pick file"
            onActionPress={() => void handlePick()}
          />
        }
        ListFooterComponent={
          selected ? (
            <View className="pt-4">
              <AppCard className="mb-3">
                <Text className="text-xs text-muted dark:text-dark-muted">Size</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatBytes(selected.sizeBytes)}</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-2">Duration</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatDuration(selected.durationMs)}</Text>
              </AppCard>
              <AppButton label="Upload" onPress={() => void handleUpload()} iconName="cloud-upload-outline" fullWidth size="lg" />
            </View>
          ) : null
        }
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={() => setSelected(null)} />}
      />
      <LoadingOverlay visible={isPicking || isUploading} message={isUploading ? 'Uploading…' : 'Opening picker…'} />
    </SafeAreaView>
  );
        }
