import React, { useCallback, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { LocalJob } from '@/store/useJobStore';
import type { RemoteJobStatus, JobMode } from '@/api/jobs';
import { useJobStore } from '@/store/useJobStore';
import { listJobs } from '@/api/jobs';
import { getServiceJobs, removeServiceJob, type ServiceJob } from '@/services/uploadService';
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
const POLL_INTERVAL_MS = 5000;

function statusToProgress(status: string): number {
  switch (status) {
    case 'queued': return 10;
    case 'uploading': return 20;
    case 'separating': return 40;
    case 'suppressing_breath': return 60;
    case 'detecting_speech': return 70;
    case 'transcribing': return 85;
    case 'review_ready':
    case 'separated': return 90;
    case 'normalizing': return 60;
    case 'mixing': return 95;
    case 'completed': return 100;
    case 'failed': return 100;
    default: return 0;
  }
}

function statusToLabel(status: string): string {
  switch (status) {
    case 'queued': return 'Queued';
    case 'uploading': return 'Uploading';
    case 'separating': return 'Separating stems';
    case 'suppressing_breath': return 'Suppressing breath';
    case 'detecting_speech': return 'Detecting narration';
    case 'transcribing': return 'Transcribing speech';
    case 'review_ready':
    case 'separated': return 'Ready to review';
    case 'normalizing': return 'Normalizing voice';
    case 'mixing': return 'Mixing';
    case 'completed': return 'Completed';
    case 'failed': return 'Failed';
    default: return 'Unknown';
  }
}

function toTaskStatus(status: string): 'pending' | 'processing' | 'completed' | 'failed' {
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  if (status === 'review_ready' || status === 'separated') return 'pending';
  return 'processing';
}

function mapServiceStatus(s: ServiceJob['status']): RemoteJobStatus {
  switch (s) {
    case 'uploading': return 'separating';
    case 'separating': return 'separating';
    case 'review_ready': return 'review_ready';
    case 'failed': return 'failed';
    default: return 'queued';
  }
}

export default function TaskQueueScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isDark } = useAppTheme();
  const jobs = useJobStore((s) => s.jobs);
  const updateJob = useJobStore((s) => s.updateJob);
  const upsertJob = useJobStore((s) => s.upsertJob);
  const removeJob = useJobStore((s) => s.removeJob);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const syncOnce = useCallback(async () => {
    try {
      const serviceJobs = await getServiceJobs();
      for (const sj of serviceJobs) {
        const local = jobs.find(
          (j) => j.jobId === sj.jobId || j.jobId === sj.localJobId || j.mergedId === sj.jobId,
        );
        if (local?.status === 'completed') continue;
        const mappedStatus = mapServiceStatus(sj.status);
        if (!local) {
          upsertJob({
            jobId: sj.jobId,
            mergedId: sj.mergedId ?? null,
            fileName: `Job ${sj.jobId}`,
            sourceUri: '',
            mode: 'song' as JobMode,
            status: mappedStatus,
            vocalsUrl: sj.vocalsUrl,
            accompanimentUrl: sj.accompanimentUrl,
            fullMixUrl: null,
            outputUrl: null,
            autoSpeechRanges: [],
            transcript: [],
            error: sj.error,
            ranges: [],
            createdAt: sj.updatedAt,
            updatedAt: sj.updatedAt,
          });
        } else if (
          mappedStatus !== local.status ||
          sj.vocalsUrl !== local.vocalsUrl ||
          sj.accompanimentUrl !== local.accompanimentUrl ||
          (sj.mergedId ?? null) !== local.mergedId ||
          sj.error !== local.error
        ) {
          updateJob(local.jobId, {
            status: mappedStatus,
            vocalsUrl: sj.vocalsUrl,
            accompanimentUrl: sj.accompanimentUrl,
            mergedId: sj.mergedId ?? local.mergedId,
            error: sj.error,
          });
        }
      }

      try {
        const remoteJobs = await listJobs();
        for (const remote of remoteJobs) {
          const local = jobs.find(
            (j) => j.jobId === remote.jobId || j.mergedId === remote.jobId,
          );
          if (!local) continue;
          if (local.status === 'completed') continue;
          const remoteTranscriptLen = remote.transcript?.length ?? 0;
          const localTranscriptLen = local.transcript?.length ?? 0;
          if (
            remote.status !== local.status ||
            remote.outputUrl !== local.outputUrl ||
            remoteTranscriptLen !== localTranscriptLen
          ) {
            updateJob(local.jobId, {
              status: remote.status,
              outputUrl: remote.outputUrl,
              error: remote.error,
              transcript: remote.transcript ?? local.transcript,
            });
          }
        }
      } catch {}

      setSyncError(null);
    } catch (e) {
      setSyncError(getErrorMessage(e));
    }
  }, [jobs, updateJob, upsertJob]);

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

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await syncOnce();
    setIsRefreshing(false);
  }, [syncOnce]);

  const handleDelete = useCallback((job: LocalJob) => {
    Alert.alert('Delete task', `Remove "${job.fileName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => {
          void (async () => {
            try { await removeServiceJob(job.jobId); } catch {}
            if (job.mergedId) {
              try { await removeServiceJob(job.mergedId); } catch {}
            }
            removeJob(job.jobId);
            Toast.show({ type: 'success', text1: 'Task deleted' });
          })();
        },
      },
    ]);
  }, [removeJob]);

  const handleOpenJob = useCallback((job: LocalJob) => {
    const status = job.status;
    if (status === 'review_ready' || status === 'separated') {
      if (!job.vocalsUrl || !job.accompanimentUrl) {
        Alert.alert('Missing stems', 'Stems not ready yet.');
        return;
      }
      navigation.navigate('NarrationMarker', {
        audioFile: {
          id: job.jobId, uri: job.sourceUri, name: job.fileName, mimeType: null,
          sizeBytes: null, durationMs: null, source: 'library', addedAt: job.createdAt,
        },
        existingMarker: null,
        jobId: job.jobId,
        vocalsUrl: job.vocalsUrl,
        accompanimentUrl: job.accompanimentUrl,
      });
      return;
    }
    if (status === 'completed') {
      Alert.alert('Completed', job.outputUrl ?? 'Ready in Reports.');
      return;
    }
    if (status === 'failed') {
      Alert.alert('Failed', job.error ?? 'Task failed.');
      return;
    }
    Alert.alert('In progress', `Task is ${statusToLabel(status)}.`);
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
                  {formatRelativeTime(item.createdAt)}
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
