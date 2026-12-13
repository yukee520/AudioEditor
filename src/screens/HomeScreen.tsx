import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
import StatTile from '@/components/StatTile';
import SectionHeader from '@/components/SectionHeader';
import AppButton from '@/components/AppButton';
import EmptyState from '@/components/EmptyState';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';

type HomeNavigation = NativeStackNavigationProp<RootStackParamList>;
const POLL_INTERVAL_MS = 10000;

function toTaskStatus(status: RemoteJobStatus): 'pending' | 'processing' | 'completed' | 'failed' {
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'review_ready') return 'pending';
  return 'processing';
}

export default function HomeScreen(): React.ReactElement {
  const navigation = useNavigation<HomeNavigation>();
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
        if (
          remote.status !== local.status ||
          remote.outputUrl !== local.outputUrl ||
          remote.vocalsUrl !== local.vocalsUrl ||
          remote.autoSpeechRanges.length !== local.autoSpeechRanges.length
        ) {
          updateJob(remote.jobId, {
            status: remote.status,
            vocalsUrl: remote.vocalsUrl,
            accompanimentUrl: remote.accompanimentUrl,
            outputUrl: remote.outputUrl,
            autoSpeechRanges: remote.autoSpeechRanges,
            error: remote.error,
          });
        }
      }
    } catch {}
  }, [jobs, updateJob]);

  useFocusEffect(
    useCallback(() => {
      void syncOnce();
      intervalRef.current = setInterval(() => void syncOnce(), POLL_INTERVAL_MS);
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    }, [syncOnce]),
  );

  const stats = useMemo(() => {
    let active = 0, completed = 0, failed = 0;
    for (const job of jobs) {
      if (job.status === 'completed') completed++;
      else if (job.status === 'failed') failed++;
      else active++;
    }
    return { active, completed, failed };
  }, [jobs]);

  const handleStartNew = useCallback(() => navigation.navigate('FilePicker'), [navigation]);

  const handleOpenJob = useCallback((job: LocalJob) => {
    if (job.status === 'review_ready') {
      const audioFile = { id: job.jobId, uri: job.sourceUri, name: job.fileName, mimeType: null, sizeBytes: null, durationMs: null, source: 'library' as const, addedAt: job.createdAt };
      navigation.navigate('NarrationMarker', { audioFile, existingMarker: null, jobId: job.jobId, vocalsUrl: job.vocalsUrl ?? '', accompanimentUrl: job.accompanimentUrl ?? '' });
    } else {
      Alert.alert('Status', `Task is currently ${job.status.replace('_', ' ')}.`);
    }
  }, [navigation]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <FlatList<LocalJob>
        data={jobs.slice(0, 3)}
        keyExtractor={(item) => item.jobId}
        ListHeaderComponent={() => (
          <View>
            <Text className="text-2xl font-bold text-text dark:text-dark-text mt-2 mb-4">Audio Processor</Text>
            <View className="flex-row gap-3 mb-4">
              <StatTile label="Active" value={String(stats.active)} iconName="time-outline" tone="primary" />
              <StatTile label="Completed" value={String(stats.completed)} iconName="checkmark-done-outline" tone="success" />
              <StatTile label="Failed" value={String(stats.failed)} iconName="alert-circle-outline" tone="danger" />
            </View>
            <AppButton label="Start new batch" onPress={handleStartNew} iconName="add-circle-outline" fullWidth size="lg" />
            {jobs.length > 0 && <SectionHeader title="Recent tasks" />}
          </View>
        )}
        renderItem={({ item }) => (
          <Pressable onPress={() => handleOpenJob(item)} className="bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-4 mb-3 active:opacity-80">
            <View className="flex-row items-start justify-between mb-2">
              <View className="flex-1 mr-2">
                <Text numberOfLines={1} className="text-base font-semibold text-text dark:text-dark-text">{item.fileName}</Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1">{formatRelativeTime(item.createdAt)}</Text>
              </View>
              <StatusBadge status={toTaskStatus(item.status)} />
            </View>
            <ProgressBar percent={item.status === 'completed' ? 100 : item.status === 'failed' ? 100 : 50} height="sm" tone={item.status === 'failed' ? 'danger' : item.status === 'completed' ? 'success' : 'primary'} />
          </Pressable>
        )}
        ListEmptyComponent={<EmptyState iconName="musical-notes-outline" title="No tasks yet" description="Start a new batch." actionLabel="Start" onActionPress={handleStartNew} />}
        contentContainerClassName="px-4 pb-8"
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={async () => { setIsRefreshing(true); await syncOnce(); setIsRefreshing(false); }} tintColor={isDark ? '#F1F5F9' : '#2563EB'} />}
      />
    </SafeAreaView>
  );
      }
