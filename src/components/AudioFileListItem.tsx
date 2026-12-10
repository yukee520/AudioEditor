import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { AudioFile } from '@/types/audio';
import { formatBytes, formatDuration } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface AudioFileListItemProps {
  file: AudioFile;
  onRemove?: (id: string) => void;
  onPress?: (id: string) => void;
  trailingLabel?: string;
  trailingIconName?: string;
}

export default function AudioFileListItem({
  file,
  onRemove,
  onPress,
  trailingLabel,
  trailingIconName = 'chevron-forward',
}: AudioFileListItemProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = isDark ? '#64748B' : '#94A3B8';
  const removeColor = isDark ? '#EF4444' : '#EF4444';

  const handlePress = useCallback((): void => {
    if (onPress) {
      onPress(file.id);
    }
  }, [file.id, onPress]);

  const handleRemove = useCallback((): void => {
    if (onRemove) {
      onRemove(file.id);
    }
  }, [file.id, onRemove]);

  const content = (
    <View className="flex-row items-center bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-3 mb-2">
      <View className="w-10 h-10 rounded-xl items-center justify-center bg-primary/10 dark:bg-primary/20 mr-3">
        <Ionicons name="musical-notes-outline" size={20} color="#2563EB" />
      </View>
      <View className="flex-1 mr-2">
        <Text
          numberOfLines={1}
          className="text-sm font-semibold text-text dark:text-dark-text"
        >
          {file.name}
        </Text>
        <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">
          {formatDuration(file.durationMs)} · {formatBytes(file.sizeBytes)}
        </Text>
      </View>
      {onRemove ? (
        <Pressable
          onPress={handleRemove}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${file.name}`}
          className="p-1.5 active:opacity-60"
        >
          <Ionicons name="close-circle-outline" size={22} color={removeColor} />
        </Pressable>
      ) : null}
      {trailingLabel ? (
        <Text className="text-xs font-medium text-primary dark:text-primary ml-2">
          {trailingLabel}
        </Text>
      ) : null}
      {onPress && !onRemove ? (
        <Ionicons name={trailingIconName} size={18} color={iconColor} className="ml-1" />
      ) : null}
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