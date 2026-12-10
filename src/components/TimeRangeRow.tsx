import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { TimeRange } from '@/types/narration';
import { formatDuration } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface TimeRangeRowProps {
  range: TimeRange;
  onRemove: (id: string) => void;
  onPress?: (id: string) => void;
}

export default function TimeRangeRow({
  range,
  onRemove,
  onPress,
}: TimeRangeRowProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const removeColor = '#EF4444';
  const chevronColor = isDark ? '#64748B' : '#94A3B8';
  const lengthMs = range.endMs - range.startMs;

  const handleRemove = useCallback((): void => {
    onRemove(range.id);
  }, [onRemove, range.id]);

  const handlePress = useCallback((): void => {
    if (onPress) {
      onPress(range.id);
    }
  }, [onPress, range.id]);

  const content = (
    <View className="flex-row items-center bg-card dark:bg-dark-card rounded-xl border border-border dark:border-dark-border px-3 py-2.5 mb-2">
      <View className="w-8 h-8 rounded-lg items-center justify-center bg-primary/10 dark:bg-primary/20 mr-3">
        <Ionicons name="time-outline" size={16} color="#2563EB" />
      </View>
      <View className="flex-1 mr-2">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">
          {formatDuration(range.startMs)} – {formatDuration(range.endMs)}
        </Text>
        <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">
          Narration segment · {formatDuration(lengthMs)}
        </Text>
      </View>
      {onPress ? (
        <Ionicons name="chevron-forward" size={16} color={chevronColor} className="mr-2" />
      ) : null}
      <Pressable
        onPress={handleRemove}
        accessibilityRole="button"
        accessibilityLabel="Remove narration segment"
        className="p-1.5 active:opacity-60"
      >
        <Ionicons name="trash-outline" size={18} color={removeColor} />
      </Pressable>
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={handlePress} accessibilityRole="button" className="active:opacity-80">
        {content}
      </Pressable>
    );
  }

  return content;
}