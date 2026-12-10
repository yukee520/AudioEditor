import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';
import AppButton from '@/components/AppButton';

export interface EmptyStateProps {
  iconName?: string;
  title: string;
  description: string;
  actionLabel?: string;
  onActionPress?: () => void;
}

export default function EmptyState({
  iconName = 'file-tray-outline',
  title,
  description,
  actionLabel,
  onActionPress,
}: EmptyStateProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = isDark ? '#64748B' : '#94A3B8';

  return (
    <View className="flex-1 items-center justify-center px-6 py-10">
      <View className="w-20 h-20 rounded-full items-center justify-center bg-border dark:bg-dark-border mb-4">
        <Ionicons name={iconName} size={40} color={iconColor} />
      </View>
      <Text className="text-lg font-semibold text-text dark:text-dark-text text-center">
        {title}
      </Text>
      <Text className="text-sm text-muted dark:text-dark-muted text-center mt-2 leading-5">
        {description}
      </Text>
      {actionLabel && onActionPress ? (
        <View className="mt-6">
          <AppButton label={actionLabel} onPress={onActionPress} iconName="add" />
        </View>
      ) : null}
    </View>
  );
}