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
import { extractAudioForUpload, downloadStem } from '@/services/audioProcessor';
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

export default function FilePickerScreen(): React.ReactElement {
  const navigation = useNavigation<FilePickerNavigation>();
  const { isPicking, pickAudioFiles } = useAudioPicker();
  const upsertJob = useJobStore((s) => s.upsertJob);
  const [selected, setSelected] = useState<AudioFile | null>(null);
  const [isWorking, setIsWorking] = useState(false);
  const [stage, setStage] = useState('');

  const handlePick = useCallback(async () => {
    const picked = await pickAudioFiles();
    if (picked.length > 0) setSelected(picked[0] ?? null);
  }, [pickAudioFiles]);

  const handleProcess = useCallback(async () => {
    if (!selected) return;
    setIsWorking(true);
    const localId = generateId('job');
    const now = Date.now();

    try {
      setStage('Extracting audio from video…');
      const extracted = await extractAudioForUpload(selected.uri, localId);
      if (!extracted.success) {
        throw new Error(`Audio extraction failed: ${extracted.error ?? 'unknown'}`);
      }

      setStage('Uploading to backend…');
      const upload = await separateAudio(extracted.outputUri, `${localId}.m4a`, 'audio/mp4', 'song');

      setStage('Waiting for separation…');
      const remote = await waitForSeparation(upload.jobId);
      if (!remote.vocalsUrl || !remote.accompanimentUrl) {
        throw new Error(remote.error ?? 'Backend did not return stems');
      }

      setStage('Downloading stems…');
      const vocalsLocal = await downloadStem(remote.vocalsUrl, upload.jobId, 'vocals');
      const accLocal = await downloadStem(remote.accompanimentUrl, upload.jobId, 'accompaniment');

      upsertJob({
        jobId: upload.jobId,
        fileName: selected.name,
        sourceUri: selected.uri,
        mode: 'song',
        status: 'review_ready',
        vocalsUrl: vocalsLocal,
        accompanimentUrl: accLocal,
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
      Alert.alert('Processing failed', getErrorMessage(error));
    } finally {
      setStage('');
      setIsWorking(false);
    }
  }, [navigation, selected, upsertJob]);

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
              <Text className="text-xs text-muted dark:text-dark-muted mt-1 mb-2">
                1. Pick a video or audio file.{'\n'}
                2. Audio track is extracted on-device.{'\n'}
                3. Upload to backend for separation.{'\n'}
                4. Review & mark narration, then export.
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
                <Text className="text-xs text-muted dark:text-dark-muted">Size</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatBytes(selected.sizeBytes)}</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-2">Duration</Text>
                <Text className="text-sm font-medium text-text dark:text-dark-text">{formatDuration(selected.durationMs)}</Text>
              </AppCard>
              <AppButton label="Process" onPress={() => void handleProcess()} iconName="play-circle-outline" fullWidth size="lg" />
            </View>
          ) : null
        }
        renderItem={({ item }) => <AudioFileListItem file={item} onRemove={() => setSelected(null)} />}
      />
      <LoadingOverlay visible={isPicking || isWorking} message={stage || 'Opening picker…'} />
    </SafeAreaView>
  );
}

interface RemoteJobLite {
  jobId: string;
  status: string;
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  error: string | null;
}

async function waitForSeparation(jobId: string): Promise<RemoteJobLite> {
  const base = 'https://yukeemc-audio-processor-backend.hf.space';
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 10000));
    try {
      const res = await fetch(`${base}/api/jobs`);
      const json = (await res.json()) as { tasks: RemoteJobLite[] };
      const found = json.tasks.find((t) => t.jobId === jobId);
      if (!found) continue;
      if (found.status === 'separated' && found.vocalsUrl && found.accompanimentUrl) {
        return {
          ...found,
          vocalsUrl: found.vocalsUrl.startsWith('http') ? found.vocalsUrl : `${base}${found.vocalsUrl}`,
          accompanimentUrl: found.accompanimentUrl.startsWith('http') ? found.accompanimentUrl : `${base}${found.accompanimentUrl}`,
        };
      }
      if (found.status === 'failed') return found;
    } catch {
      // ignore transient errors
    }
  }
  return { jobId, status: 'failed', vocalsUrl: null, accompanimentUrl: null, error: 'Timed out waiting for separation' };
    }
