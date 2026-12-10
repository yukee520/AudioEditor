import React from 'react';
import { Text, View } from 'react-native';
import type { TaskStatus } from '@/types/process';
import { TASK_STATUS_LABELS } from '@/types/process';

export interface StatusBadgeProps {
  status: TaskStatus;
}

const STATUS_STYLES: Record<TaskStatus, { container: string; text: string; dot: string }> = {
  pending: {
    container: 'bg-muted/15 dark:bg-dark-muted/20',
    text: 'text-muted dark:text-dark-muted',
    dot: 'bg-muted dark:bg-dark-muted',
  },
  processing: {
    container: 'bg-primary/10 dark:bg-primary/20',
    text: 'text-primary dark:text-primary',
    dot: 'bg-primary dark:bg-primary',
  },
  completed: {
    container: 'bg-success/10 dark:bg-success/20',
    text: 'text-success dark:text-success',
    dot: 'bg-success dark:bg-success',
  },
  failed: {
    container: 'bg-danger/10 dark:bg-danger/20',
    text: 'text-danger dark:text-danger',
    dot: 'bg-danger dark:bg-danger',
  },
  cancelled: {
    container: 'bg-border dark:bg-dark-border',
    text: 'text-muted dark:text-dark-muted',
    dot: 'bg-muted dark:bg-dark-muted',
  },
};

export default function StatusBadge({ status }: StatusBadgeProps): React.ReactElement {
  const style = STATUS_STYLES[status];
  return (
    <View className={['flex-row items-center px-2 py-1 rounded-full', style.container].join(' ')}>
      <View className={['w-1.5 h-1.5 rounded-full mr-1.5', style.dot].join(' ')} />
      <Text className={['text-xs font-medium', style.text].join(' ')}>
        {TASK_STATUS_LABELS[status]}
      </Text>
    </View>
  );
}