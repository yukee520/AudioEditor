import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { ReportEntry } from '@/types/report';
import { getLufsDeltaLabel } from '@/types/report';
import { PROCESS_MODE_LABELS } from '@/types/process';
import { formatDb, formatDuration, formatRelativeTime } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface ReportListItemProps {
  entry: ReportEntry;
  onPress: (entry: ReportEntry) => void;
}

const STATUS_TONE: Record<ReportEntry['status'], { text: string; icon: string }> = {
  completed: { text: 'text-success dark:text-success', icon: 'checkmark-circle-outline' },
  failed: { text: 'text-danger dark:text-danger', icon: 'close-circle-outline' },
  cancelled: { text: 'text-muted dark:text-dark-muted', icon: 'remove-circle-outline' },
};

export default function ReportListItem({ entry, onPress }: ReportListItemProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const chevronColor = isDark ? '#64748B' : '#94A3B8';
  const tone = STATUS_TONE[entry.status];

  const handlePress = useCallback((): void => {
    onPress(entry);
  }, [entry, onPress]);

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
            {entry.fileName}
          </Text>
          <Text className="text-xs text-muted dark:text-dark-muted mt-1">
            {PROCESS_MODE_LABELS[entry.mode]} · {formatRelativeTime(entry.createdAt)}
          </Text>
        </View>
        <View className="flex-row items-center">
          <Ionicons name={tone.icon} size={18} color={isDark ? undefined : undefined} className={tone.text} />
          <Text className={['text-xs font-medium ml-1', tone.text].join(' ')}>
            {entry.status === 'completed' ? 'Done' : entry.status === 'failed' ? 'Failed' : 'Cancelled'}
          </Text>
        </View>
      </View>

      <View className="mt-3 flex-row items-center justify-between">
        <View>
          <Text className="text-xs text-muted dark:text-dark-muted">Loudness</Text>
          <Text className="text-sm font-medium text-text dark:text-dark-text mt-0.5">
            {getLufsDeltaLabel(entry)}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-xs text-muted dark:text-dark-muted">True Peak</Text>
          <Text className="text-sm font-medium text-text dark:text-dark-text mt-0.5">
            {formatDb(entry.outputTruePeakDb)}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-xs text-muted dark:text-dark-muted">Duration</Text>
          <Text className="text-sm font-medium text-text dark:text-dark-text mt-0.5">
            {formatDuration(entry.processingTimeMs)}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={chevronColor} />
      </View>

      {entry.warning ? (
        <View className="mt-2 flex-row items-center bg-danger/10 dark:bg-danger/20 rounded-lg px-2 py-1.5">
          <Ionicons name="warning-outline" size={14} color="#EF4444" />
          <Text className="text-xs text-danger dark:text-danger ml-1 flex-1" numberOfLines={2}>
            {entry.warning}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}