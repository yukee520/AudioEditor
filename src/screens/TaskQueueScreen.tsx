import React, { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { LocalJob } from '@/store/useJobStore';
import type { RemoteJobStatus } from '@/api/jobs';
import { useJobStore } from '@/store/useJobStore';
import { listJobs, deleteJob } from '@/api/jobs';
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
  const map: Record<RemoteJobStatus, number> = {
    queued: 10, separating: 30, suppressing_breath: 50, normalizing: 60,
    detecting_speech: 70, review_ready: 80, mixing: 90, completed: 100, failed: 100,
  };
  return map[status] ?? 0;
}
function statusToLabel(status: RemoteJobStatus): string {
  const map: Record<RemoteJobStatus, string> = {
    queued: 'Queued', separating: 'Separating stems', suppressing_breath: 'Suppressing breath',
    normalizing: 'Normalizing voice', detecting_speech: 'Detecting narration',
    review_ready: 'Ready to review', mixing: 'Mixing', completed: 'Completed', failed: 'Failed',
  };
  return map[status] ?? 'Unknown';
}
function toTaskStatus(s: RemoteJobStatus): 'pending' | 'processing' | 'completed' | 'failed' {
  if (s === 'completed') return 'completed';
  if (s === 'failed') return 'failed';
  if (s === 'review_ready') return 'pending';
  return 'processing';
}

export default function TaskQueueScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isDark } = useAppTheme();
  const jobs = useJobStore((s) => s.jobs);
  const updateJob = useJobStore((s) => s.updateJob);
  const removeJob = useJobStore((s) => s.removeJob);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const syncOnce = useCallback(async () => {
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
          remote.mode !== local.mode
        ) {
          updateJob(remote.jobId, {
            status: remote.status, mode: remote.mode,
            vocalsUrl: remote.vocalsUrl, accompanimentUrl: remote.accompanimentUrl,
            fullMixUrl: remote.fullMixUrl, outputUrl: remote.outputUrl,
            autoSpeechRanges: remote.autoSpeechRanges, error: remote.error,
          });
        }
      }
      setSyncError(null);
    } catch (e) {
      setSyncError(getErrorMessage(e));
    }
  }, [jobs, updateJob]);

  useFocusEffect(useCallback(() => {
    void syncOnce();
    intervalRef.current = setInterval(() => void syncOnce(), POLL_INTERVAL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [syncOnce]));

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await syncOnce();
    setIsRefreshing(false);
  }, [syncOnce]);

  const handleDelete = useCallback((job: LocalJob) => {
    Alert.alert('Delete task', `Remove "${job.fileName}" and its files from the server?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await deleteJob(job.jobId);
            } catch (e) {
              // 即使服务端删除失败也移除本地
              console.log('delete remote error', e);
            }
            removeJob(job.jobId);
            Toast.show({ type: 'success', text1: 'Task deleted' });
          })();
        },
      },
    ]);
  }, [removeJob]);

  const handleOpenJob = useCallback((job: LocalJob) => {
    if (job.mode === 'voice') {
      if (job.outputUrl) Alert.alert('Completed', `Output: ${job.outputUrl}`);
      else Alert.alert('Processing', 'Voice normalization is still running.');
      return;
    }
    if (job.status === 'review_ready') {
      navigation.navigate('NarrationMarker', {
        audioFile: {
          id: job.jobId, uri: job.sourceUri, name: job.fileName, mimeType: null,
          sizeBytes: null, durationMs: null, source: 'library', addedAt: job.createdAt,
        },
        existingMarker: null,
        jobId: job.jobId,
        vocalsUrl: job.vocalsUrl ?? '',
        accompanimentUrl: job.accompanimentUrl ?? '',
      });
      return;
    }
    if (job.status === 'completed') {
      Alert.alert('Completed', job.outputUrl ?? 'Ready in Reports.');
      return;
    }
    if (job.status === 'failed') {
      Alert.alert('Failed', job.error ?? 'Task failed.');
      return;
    }
    Alert.alert('In progress', `Task is ${statusToLabel(job.status)}.`);
  }, [navigation]);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Tasks"
        subtitle={jobs.length === 0 ? 'No tasks yet' : `${jobs.length} task${jobs.length === 1 ? '' : 's'}`}
        rightIconName="add"
        onRightPress={() => navigation.navigate('FilePicker')}
      />
      <FlatList<LocalJob>
        data={jobs}
        keyExtractor={(item) => item.jobId}
        contentContainerClassName="px-4 pt-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={isDark ? '#F1F5F9' : '#2563EB'}
            colors={['#2563EB']}
            progressBackgroundColor={isDark ? '#1E293B' : '#FFFFFF'}
          />
        }
        ListEmptyComponent={
          syncError
            ? <ErrorState message={syncError} onRetry={() => void handleRefresh()} />
            : <EmptyState
                iconName="list-outline"
                title="No tasks"
                description="Upload an audio or video file to start a new task."
                actionLabel="Upload media"
                onActionPress={() => navigation.navigate('FilePicker')}
              />
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => handleOpenJob(item)}
            className="bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-4 mb-3 active:opacity-80"
          >
            <View className="flex-row items-start justify-between mb-2">
              <View className="flex-1 mr-2">
                <Text numberOfLines={1} className="text-base font-semibold text-text dark:text-dark-text">
                  {item.fileName}
                </Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1">
                  {item.mode === 'voice' ? 'Read / Voice' : 'Song'} · {formatRelativeTime(item.createdAt)}
                </Text>
              </View>
              <View className="flex-row items-center">
                <StatusBadge status={toTaskStatus(item.status)} />
                <Pressable
                  onPress={() => handleDelete(item)}
                  className="ml-2 p-1.5 active:opacity-60"
                >
                  <Ionicons name="trash-outline" size={20} color="#EF4444" />
                </Pressable>
              </View>
            </View>
            <ProgressBar
              percent={statusToProgress(item.status)}
              height="sm"
              tone={item.status === 'failed' ? 'danger' : item.status === 'completed' ? 'success' : 'primary'}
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
                label="Upload new media"
                onPress={() => navigation.navigate('FilePicker')}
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
