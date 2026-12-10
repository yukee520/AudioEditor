import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { Task } from '@/types/task';
import { getTaskDisplayPercent } from '@/types/task';
import { PROCESS_MODE_LABELS, TASK_STAGE_LABELS } from '@/types/process';
import { formatRelativeTime } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';
import StatusBadge from '@/components/StatusBadge';
import ProgressBar from '@/components/ProgressBar';

export interface TaskListItemProps {
  task: Task;
  onPress: (taskId: string) => void;
}

export default function TaskListItem({ task, onPress }: TaskListItemProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const chevronColor = isDark ? '#64748B' : '#94A3B8';
  const percent = getTaskDisplayPercent(task);
  const isActive = task.status === 'processing' || task.status === 'pending';

  const handlePress = useCallback((): void => {
    onPress(task.id);
  }, [onPress, task.id]);

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      className="bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-4 mb-3 active:opacity-80"
    >
      <View className="flex-row items-start justify-between">
        <View className="flex-1 mr-2">
          <Text
            numberOfLines={1}
            className="text-base font-semibold text-text dark:text-dark-text"
          >
            {task.fileName}
          </Text>
          <Text className="text-xs text-muted dark:text-dark-muted mt-1">
            {PROCESS_MODE_LABELS[task.config.mode]} · {formatRelativeTime(task.createdAt)}
          </Text>
        </View>
        <StatusBadge status={task.status} />
      </View>

      {isActive ? (
        <View className="mt-3">
          <ProgressBar percent={percent} height="sm" />
          <Text className="text-xs text-muted dark:text-dark-muted mt-1.5">
            {TASK_STAGE_LABELS[task.progress.stage]} · {task.progress.message}
          </Text>
        </View>
      ) : null}

      <View className="flex-row items-center justify-between mt-3">
        <Text className="text-xs text-muted dark:text-dark-muted">
          {task.status === 'completed' && task.result?.outputName
            ? `Output: ${task.result.outputName}`
            : task.status === 'failed' && task.error
              ? task.error.message
              : 'Tap to view details'}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={chevronColor} />
      </View>
    </Pressable>
  );
}