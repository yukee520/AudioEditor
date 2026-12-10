import React, { useCallback } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { Task } from '@/types/task';
import { getTaskDisplayPercent } from '@/types/task';
import {
  PROCESS_MODE_LABELS,
  TASK_STAGE_LABELS,
  getStagesForMode,
} from '@/types/process';
import { cancelTask, retryTask } from '@/api/tasks';
import { useTask } from '@/hooks/useTask';
import { TASKS_QUERY_KEY } from '@/hooks/useTasks';
import { getErrorMessage } from '@/utils/error';
import { formatDb, formatDuration, formatLufs, formatRelativeTime } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';
import SectionHeader from '@/components/SectionHeader';
import ErrorState from '@/components/ErrorState';

type TaskDetailNavigation = NativeStackNavigationProp<RootStackParamList, 'TaskDetail'>;
type TaskDetailRoute = RouteProp<RootStackParamList, 'TaskDetail'>;

export default function TaskDetailScreen(): React.ReactElement {
  const navigation = useNavigation<TaskDetailNavigation>();
  const route = useRoute<TaskDetailRoute>();
  const queryClient = useQueryClient();
  const { isDark } = useAppTheme();
  const { taskId } = route.params;
  const { task, isLoading, isError, errorMessage, refetch } = useTask(taskId);

  const invalidate = useCallback((): void => {
    void queryClient.invalidateQueries({ queryKey: ['task', taskId] });
    void queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
  }, [queryClient, taskId]);

  const cancelMutation = useMutation({
    mutationFn: () => cancelTask(taskId),
    onSuccess: (): void => {
      Toast.show({ type: 'success', text1: 'Task cancelled' });
      invalidate();
    },
    onError: (error: unknown): void => {
      Toast.show({ type: 'error', text1: 'Could not cancel task', text2: getErrorMessage(error) });
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => retryTask(taskId),
    onSuccess: (): void => {
      Toast.show({ type: 'success', text1: 'Task restarted' });
      invalidate();
    },
    onError: (error: unknown): void => {
      Toast.show({ type: 'error', text1: 'Could not retry task', text2: getErrorMessage(error) });
    },
  });

  const handleBack = useCallback((): void => {
    navigation.goBack();
  }, [navigation]);

  const handleCancel = useCallback((): void => {
    Alert.alert('Cancel task', 'Are you sure you want to cancel this task?', [
      { text: 'Keep processing', style: 'cancel' },
      { text: 'Cancel task', style: 'destructive', onPress: () => cancelMutation.mutate() },
    ]);
  }, [cancelMutation]);

  const handleRetry = useCallback((): void => {
    retryMutation.mutate();
  }, [retryMutation]);

  if (isLoading) {
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
        <ScreenHeader title="Task details" onBack={handleBack} />
        <View className="flex-1 items-center justify-center">
          <Text className="text-sm text-muted dark:text-dark-muted">Loading task…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isError || !task) {
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
        <ScreenHeader title="Task details" onBack={handleBack} />
        <ErrorState message={errorMessage ?? 'Unable to load this task.'} onRetry={refetch} />
      </SafeAreaView>
    );
  }

  const percent = getTaskDisplayPercent(task);
  const stages = getStagesForMode(task.config.mode);
  const activeStageIndex = stages.indexOf(task.progress.stage);
  const isActive = task.status === 'pending' || task.status === 'processing';
  const isTerminal = task.status === 'completed' || task.status === 'failed' || task.status === 'cancelled';
  const iconColor = isDark ? '#F1F5F9' : '#0F172A';

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Task details" subtitle={task.fileName} onBack={handleBack} />
      <ScrollView contentContainerClassName="px-4 pt-4 pb-8" showsVerticalScrollIndicator={false}>
        <AppCard className="mb-3">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-sm font-semibold text-text dark:text-dark-text">Status</Text>
            <StatusBadge status={task.status} />
          </View>
          <Text className="text-xs text-muted dark:text-dark-muted">
            {PROCESS_MODE_LABELS[task.config.mode]} · Created {formatRelativeTime(task.createdAt)}
          </Text>
          <View className="mt-3">
            <ProgressBar
              percent={percent}
              height="md"
              tone={task.status === 'failed' ? 'danger' : task.status === 'completed' ? 'success' : 'primary'}
              indeterminate={isActive && task.progress.percent <= 0}
            />
            <Text className="text-xs text-muted dark:text-dark-muted mt-1.5">
              {TASK_STAGE_LABELS[task.progress.stage]}
              {isActive ? ` · ${task.progress.message}` : ''}
            </Text>
          </View>
        </AppCard>

        <SectionHeader title="Stage timeline" />
        <AppCard className="mb-3">
          {stages.map((stage, index) => {
            const reached = activeStageIndex >= index;
            const isCurrent = activeStageIndex === index && isActive;
            const color = isCurrent ? '#2563EB' : reached ? '#10B981' : isDark ? '#334155' : '#E2E8F0';
            return (
              <View key={stage} className="flex-row items-center mb-2 last:mb-0">
                <View
                  className="w-6 h-6 rounded-full items-center justify-center mr-3"
                  style={{ backgroundColor: `${color}22` }}
                >
                  <Ionicons
                    name={reached ? 'checkmark' : 'ellipse-outline'}
                    size={14}
                    color={color}
                  />
                </View>
                <Text
                  className={[
                    'text-sm',
                    reached ? 'text-text dark:text-dark-text' : 'text-muted dark:text-dark-muted',
                    isCurrent ? 'font-semibold' : '',
                  ].join(' ')}
                >
                  {TASK_STAGE_LABELS[stage]}
                </Text>
              </View>
            );
          })}
        </AppCard>

        {task.result ? (
          <>
            <SectionHeader title="Result" />
            <AppCard className="mb-3">
              <ResultRow label="Output" value={task.result.outputName ?? '—'} />
              <ResultRow label="Original loudness" value={formatLufs(task.result.originalLufs)} />
              <ResultRow label="Target loudness" value={formatLufs(task.result.targetLufs)} />
              <ResultRow label="True peak" value={formatDb(task.result.outputTruePeakDb)} />
              <ResultRow label="Duration" value={formatDuration(task.result.durationMs)} />
            </AppCard>
          </>
        ) : null}

        {task.error ? (
          <View className="bg-danger/10 dark:bg-danger/20 rounded-xl p-3 mb-3">
            <Text className="text-sm font-semibold text-danger dark:text-danger">Processing error</Text>
            <Text className="text-xs text-danger dark:text-danger mt-1">{task.error.message}</Text>
          </View>
        ) : null}

        <View className="mt-2">
          {isActive ? (
            <AppButton
              label="Cancel task"
              onPress={handleCancel}
              variant="danger"
              iconName="close-circle-outline"
              fullWidth
              loading={cancelMutation.isPending}
            />
          ) : null}
          {isTerminal && task.status !== 'completed' ? (
            <View className="mt-2">
              <AppButton
                label="Retry task"
                onPress={handleRetry}
                iconName="refresh"
                fullWidth
                loading={retryMutation.isPending}
              />
            </View>
          ) : null}
        </View>

        <View className="mt-4">
          <Ionicons name="information-circle-outline" size={16} color={iconColor} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

interface ResultRowProps {
  label: string;
  value: string;
}

function ResultRow({ label, value }: ResultRowProps): React.ReactElement {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text className="text-xs text-muted dark:text-dark-muted">{label}</Text>
      <Text className="text-sm font-medium text-text dark:text-dark-text ml-3 flex-1 text-right" numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}