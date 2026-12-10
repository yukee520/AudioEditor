import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

export default function SectionHeader({
  title,
  actionLabel,
  onActionPress,
}: SectionHeaderProps): React.ReactElement {
  return (
    <View className="flex-row items-center justify-between px-1 mb-2 mt-4">
      <Text className="text-sm font-semibold uppercase tracking-wide text-muted dark:text-dark-muted">
        {title}
      </Text>
      {actionLabel && onActionPress ? (
        <Pressable
          onPress={onActionPress}
          accessibilityRole="button"
          className="active:opacity-60"
        >
          <Text className="text-sm font-medium text-primary dark:text-primary">
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}