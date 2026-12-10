import React from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface ScreenHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightIconName?: string;
  onRightPress?: () => void;
  rightLabel?: string;
}

export default function ScreenHeader({
  title,
  subtitle,
  onBack,
  rightIconName,
  onRightPress,
  rightLabel,
}: ScreenHeaderProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = isDark ? '#F1F5F9' : '#0F172A';

  return (
    <View className="flex-row items-center px-4 py-3 bg-background dark:bg-dark-bg border-b border-border dark:border-dark-border">
      {onBack ? (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          className="mr-3 p-1 active:opacity-60"
        >
          <Ionicons name="chevron-back" size={24} color={iconColor} />
        </Pressable>
      ) : null}
      <View className="flex-1">
        <Text
          numberOfLines={1}
          className="text-lg font-bold text-text dark:text-dark-text"
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={1}
            className="text-xs text-muted dark:text-dark-muted mt-0.5"
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {onRightPress ? (
        <Pressable
          onPress={onRightPress}
          accessibilityRole="button"
          accessibilityLabel={rightLabel ?? 'Header action'}
          className="ml-3 flex-row items-center p-1 active:opacity-60"
        >
          {rightIconName ? (
            <Ionicons name={rightIconName} size={22} color={iconColor} />
          ) : null}
          {rightLabel ? (
            <Text className="text-sm font-medium text-primary dark:text-primary ml-1">
              {rightLabel}
            </Text>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}