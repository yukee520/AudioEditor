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
import { getErrorMessage } from '@/utils/error';
import { formatRelativeTime } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';

type Nav = NativeStackNavigationProp<RootStackParamList>;

const POLL_INTERVAL_MS = 10000;

function statusToProgress(status: RemoteJobStatus): number {
  switch (status) {
    case 'queued':
      return 10;
    case 'separating':
      return 30;
    case 'suppressing_breath':
      return 50;
    case 'detecting_speech':
      return 70;
    case 'review_ready':
      return 80;
    case 'mixing':
      return 90;
    case 'completed':
      return 100;
    case 'failed':
      return 100;
    default:
      return 0;
  }
}

function statusToLabel(status: RemoteJobStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued';
    case 'separating':
      return 'Separating stems';
    case 'suppressing_breath':
      return 'Suppressing breath sounds';
    case 'detecting_speech':
      return 'Detecting narration';
    case 'review_ready':
      return 'Ready to review narration';
    case 'mixing':
      return 'Adding reverb & mixing';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    default:
      return 'Unknown';
  }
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
  const jobs = useJobStore((s) => s.jobs);
  const updateJob = useJobStore((s) => s.updateJob);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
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
          remote.fullMixUrl !== local.fullMixUrl ||
          remote.autoSpeechRanges.length !== local.autoSpeechRanges.length
        ) {
          updateJob(remote.jobId, {
            status: remote.status,
            vocalsUrl: remote.vocalsUrl,
            accompanimentUrl: remote.accompanimentUrl,
            fullMixUrl: remote.fullMixUrl,
            outputUrl: remote.outputUrl,
            autoSpeechRanges: remote.autoSpeechRanges,
            error: remote.error,
          });
        }
      }
      setSyncError(null);
    } catch (e) {
      setSyncError(getErrorMessage(e));
    }
  }, [jobs, updateJob]);

  useFocusEffect(
    useCallback(() => {
      void syncOnce();
      intervalRef.current = setInterval(() => {
        void syncOnce();
      }, POLL_INTERVAL_MS);
      return () => {
        if (intervalRef.current !== null) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      };
    }, [syncOnce]),
  );

  const handleRefresh = useCallback(async (): Promise<void> => {
    setIsRefreshing(true);
    await syncOnce();
    setIsRefreshing(false);
  }, [syncOnce]);

  const handleStartNew = useCallback((): void => {
    navigation.navigate('FilePicker');
  }, [navigation]);

  const handleOpenJob = useCallback(
    (job: LocalJob): void => {
      if (job.status === 'review_ready') {
        const audioFile = {
          id: job.jobId,
          uri: job.sourceUri,
          name: job.fileName,
          mimeType: null,
          sizeBytes: null,
          durationMs: null,
          source: 'library' as const,
          addedAt: job.createdAt,
        };
        navigation.navigate('NarrationMarker', {
          audioFile,
          existingMarker: null,
          jobId: job.jobId,
          vocalsUrl: job.vocalsUrl ?? '',
          accompanimentUrl: job.accompanimentUrl ?? '',
        });
        return;
      }
      if (job.status === 'completed') {
        Alert.alert(
          'Completed',
          job.outputUrl ? `Output: ${job.outputUrl}` : 'Final audio is ready in Reports.',
          [{ text: 'OK' }],
        );
        return;
      }
      if (job.status === 'failed') {
        Alert.alert('Failed', job.error ?? 'This task failed.');
        return;
      }
      Alert.alert(
        'In progress',
        `Task is currently ${statusToLabel(job.status)}.`,
      );
    },
    [navigation],
  );

  const headerSubtitle = useMemo<string>(() => {
    if (jobs.length === 0) return 'No tasks yet';
    return `${jobs.length} task${jobs.length === 1 ? '' : 's'}`;
  }, [jobs.length]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Tasks"
        subtitle={headerSubtitle}
        rightIconName="add"
        onRightPress={handleStartNew}
      />
      <FlatList<LocalJob>
        data={jobs}
        keyExtractor={(item) => item.jobId}
        contentContainerClassName="px-4 pt-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void handleRefresh();
            }}
            tintColor={isDark ? '#F1F5F9' : '#2563EB'}
            colors={['#2563EB']}
            progressBackgroundColor={isDark ? '#1E293B' : '#FFFFFF'}
          />
        }
        ListEmptyComponent={
          syncError ? (
            <ErrorState
              message={syncError}
              onRetry={() => {
                void handleRefresh();
              }}
            />
          ) : (
            <EmptyState
              iconName="list-outline"
              title="No tasks"
              description="Upload an audio file to start a new processing task."
              actionLabel="Upload audio"
              onActionPress={handleStartNew}
            />
          )
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => handleOpenJob(item)}
            accessibilityRole="button"
            className="bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-4 mb-3 active:opacity-80"
          >
            <View className="flex-row items-start justify-between mb-2">
              <View className="flex-1 mr-2">
                <Text
                  numberOfLines={1}
                  className="text-base font-semibold text-text dark:text-dark-text"
                >
                  {item.fileName}
                </Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1">
                  {formatRelativeTime(item.createdAt)}
                </Text>
              </View>
              <StatusBadge status={toTaskStatus(item.status)} />
            </View>
            <ProgressBar
              percent={statusToProgress(item.status)}
              height="sm"
              tone={
                item.status === 'failed'
                  ? 'danger'
                  : item.status === 'completed'
                    ? 'success'
                    : 'primary'
              }
            />
            <Text className="text-xs text-muted dark:text-dark-muted mt-1.5">
              {statusToLabel(item.status)}
              {item.error ? ` · ${item.error}` : ''}
            </Text>
          </Pressable>
        )}
        ListFooterComponent={
          jobs.length > 0 ? (
            <View className="pt-4">
              <AppButton
                label="Upload new audio"
                onPress={handleStartNew}
                iconName="cloud-upload-outline"
                fullWidth
                variant="secondary"
              />
            </View>
          ) : null
        }
      />
    </SafeAreaView>
  );
      }
