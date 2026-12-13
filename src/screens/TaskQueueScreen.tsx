import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import type { LocalJob } from '@/store/useJobStore';
import type { RemoteJobStatus } from '@/api/jobs';
import { useJobStore } from '@/store/useJobStore';
import { listJobs } from '@/api/jobs';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatRelativeTime } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';
import EmptyState from '@/components/EmptyState';

type Nav = NativeStackNavigationProp<RootStackParamList>;
const POLL_INTERVAL_MS = 10000;

function statusToProgress(status: RemoteJobStatus): number {
  const map: Record<RemoteJobStatus, number> = { queued: 10, separating: 30, suppressing_breath: 50, detecting_speech: 70, review_ready: 80, mixing: 90, completed: 100, failed: 100 };
  return map[status] ?? 0;
}

function statusToLabel(status: RemoteJobStatus): string {
  const map: Record<RemoteJobStatus, string> = { queued: 'Queued', separating: 'Separating stems', suppressing_breath: 'Suppressing breath', detecting_speech: 'Detecting narration', review_ready: 'Ready to review', mixing: 'Mixing', completed: 'Completed', failed: 'Failed' };
  return map[status] ?? 'Unknown';
}

function toTaskStatus(status: RemoteJobStatus): 'pending' | 'processing' | 'completed' | 'failed' {
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'review_ready') return 'pending';
  return 'processing';
}

export default function TaskQueueScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isDark } = useAppTheme();
  const jobs = useJobStore((state) => state.jobs);
  const updateJob = useJobStore((state) => state.updateJob);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const syncOnce = useCallback(async (): Promise<void> => {
    try {
      const remoteJobs = await listJobs();
      for (const remote of remoteJobs) {
        const local = jobs.find((j) => j.jobId === remote.jobId);
        if (!local) continue;
        if (remote.status !== local.status || remote.outputUrl !== local.outputUrl || remote.vocalsUrl !== local.vocalsUrl || remote.autoSpeechRanges.length !== local.autoSpeechRanges.length) {
          updateJob(remote.jobId, { status: remote.status, vocalsUrl: remote.vocalsUrl, accompanimentUrl: remote.accompanimentUrl, outputUrl: remote.outputUrl, autoSpeechRanges: remote.autoSpeechRanges, error: remote.error });
        }
      }
    } catch {}
  }, [jobs, updateJob]);

  useFocusEffect(useCallback(() => {
    void syncOnce();
    intervalRef.current = setInterval(() => void syncOnce(), POLL_INTERVAL_MS);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [syncOnce]));

  const handleOpenJob = useCallback((job: LocalJob) => {
    if (job.status === 'review_ready') {
      const audioFile = { id: job.jobId, uri: job.sourceUri, name: job.fileName, mimeType: null, sizeBytes: null, durationMs: null, source: 'library' as const, addedAt: job.createdAt };
      navigation.navigate('NarrationMarker', { audioFile, existingMarker: null, jobId: job.jobId, vocalsUrl: job.vocalsUrl ?? '', accompanimentUrl: job.accompanimentUrl ?? '' });
    } else if (job.status === 'completed') {
      Alert.alert('Completed', 'Output is ready. You can find the final audio in reports.');
    } else {
      Alert.alert('Status', `Task is currently ${job.status.replace('_', ' ')}.`);
    }
  }, [navigation]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Tasks" subtitle={`${jobs.length} task${jobs.length === 1 ? '' : 's'}`} rightIconName="add" onRightPress={() => navigation.navigate('FilePicker')} />
      <FlatList<LocalJob>
        data={jobs}
        keyExtractor={(item) => item.jobId}
        contentContainerClassName="px-4 pt-4 pb-8"
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={async () => { setIsRefreshing(true); await syncOnce(); setIsRefreshing(false); }} tintColor={isDark ? '#F1F5F9' : '#2563EB'} />}
        renderItem={({ item }) => (
          <Pressable onPress={() => handleOpenJob(item)} className="bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-4 mb-3 active:opacity-80">
            <View className="flex-row items-start justify-between mb-2">
              <View className="flex-1 mr-2">
                <Text numberOfLines={1} className="text-base font-semibold text-text dark:text-dark-text">{item.fileName}</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1">{formatRelativeTime(item.createdAt)}</Text>
              </View>
              <StatusBadge status={toTaskStatus(item.status)} />
            </View>
            <ProgressBar percent={statusToProgress(item.status)} height="sm" tone={item.status === 'failed' ? 'danger' : item.status === 'completed' ? 'success' : 'primary'} />
            <Text className="text-xs text-muted dark:text-dark-muted mt-1.5">{statusToLabel(item.status)}</Text>
          </Pressable>
        )}
        ListEmptyComponent={<EmptyState iconName="list-outline" title="No tasks" description="Upload an audio file." actionLabel="Upload" onActionPress={() => navigation.navigate('FilePicker')} />}
      />
    </SafeAreaView>
  );
      }
