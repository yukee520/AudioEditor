import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import type { RemoteJob } from '@/api/jobs';
import { listJobs } from '@/api/jobs';
import { useJobStore, type LocalJob } from '@/store/useJobStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { getErrorMessage } from '@/utils/error';
import { formatRelativeTime } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppButton from '@/components/AppButton';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import SectionHeader from '@/components/SectionHeader';
import AppCard from '@/components/AppCard';

type TaskQueueNavigation = NativeStackNavigationProp<RootStackParamList>;

const POLL_INTERVAL_MS = 10000;

function statusToProgress(status: LocalJob['status']): number {
  switch (status) {
    case 'separating':
      return 40;
    case 'separated':
      return 60;
    case 'mixing':
      return 85;
    case 'completed':
      return 100;
    case 'failed':
      return 100;
    default:
      return 0;
  }
}

function statusToLabel(status: LocalJob['status']): string {
  switch (status) {
    case 'separating':
      return 'Separating stems';
    case 'separated':
      return 'Ready to mark narration';
    case 'mixing':
      return 'Mixing final audio';
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    default:
      return 'Unknown';
  }
}

function toTaskStatus(status: LocalJob['status']): 'pending' | 'processing' | 'completed' | 'failed' {
  if (status === 'completed') {
    return 'completed';
  }
  if (status === 'failed') {
    return 'failed';
  }
  if (status === 'separated') {
    return 'pending';
  }
  return 'processing';
}

export default function TaskQueueScreen(): React.ReactElement {
  const navigation = useNavigation<TaskQueueNavigation>();
  const { isDark } = useAppTheme();
  const jobs = useJobStore((state) => state.jobs);
  const updateJob = useJobStore((state) => state.updateJob);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const syncOnce = useCallback(async (): Promise<void> => {
    try {
      const remoteJobs: RemoteJob[] = await listJobs();
      for (const remote of remoteJobs) {
        const local = jobs.find((job) => job.jobId === remote.jobId);
        if (!local) {
          continue;
        }
        if (
          remote.status !== local.status ||
          remote.outputUrl !== local.outputUrl ||
          remote.error !== local.error
        ) {
          updateJob(remote.jobId, {
            status: remote.status,
            outputUrl: remote.outputUrl,
            error: remote.error,
          });
        }
      }
      setSyncError(null);
    } catch (error) {
      setSyncError(getErrorMessage(error));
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

  useEffect(() => {
    return () => {
      if (intervalRef.current !== null) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, []);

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
      if (job.status === 'completed' && job.outputUrl) {
        navigation.navigate('TaskDetail', { taskId: job.jobId });
        return;
      }
      if (job.status === 'failed') {
        navigation.navigate('TaskDetail', { taskId: job.jobId });
        return;
      }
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
        existingMarker: job.ranges.length > 0
          ? { fileName: job.fileName, sourceUri: job.sourceUri, ranges: job.ranges, updatedAt: job.updatedAt }
          : null,
        jobId: job.jobId,
        vocalsUrl: job.vocalsUrl ?? '',
        accompanimentUrl: job.accompanimentUrl ?? '',
      });
    },
    [navigation],
  );

  const renderEmpty = (): React.ReactElement => {
    if (syncError) {
      return (
        <ErrorState
          message={syncError}
          onRetry={() => {
            void handleRefresh();
          }}
        />
      );
    }
    return (
      <EmptyState
        iconName="list-outline"
        title="Your queue is empty"
        description="Upload an audio file to start a new processing task."
        actionLabel="Upload audio"
        onActionPress={handleStartNew}
      />
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Tasks"
        subtitle={jobs.length > 0 ? `${jobs.length} task${jobs.length === 1 ? '' : 's'}` : 'No tasks yet'}
        rightIconName="add"
        onRightPress={handleStartNew}
      />
      <FlatList<LocalJob>
        data={jobs}
        keyExtractor={(item) => item.jobId}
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
        ListHeaderComponent={
          jobs.length > 0 ? (
            <View className="mb-2">
              <SectionHeader title="All tasks" />
            </View>
          ) : null
        }
        ListEmptyComponent={renderEmpty}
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
      />
    </SafeAreaView>
  );
      }
