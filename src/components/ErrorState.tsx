import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';
import AppButton from '@/components/AppButton';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
}

export default function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Try again',
}: ErrorStateProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = isDark ? '#EF4444' : '#EF4444';

  return (
    <View className="flex-1 items-center justify-center px-6 py-10">
      <View className="w-20 h-20 rounded-full items-center justify-center bg-danger/10 dark:bg-danger/20 mb-4">
        <Ionicons name="alert-circle-outline" size={40} color={iconColor} />
      </View>
      <Text className="text-lg font-semibold text-text dark:text-dark-text text-center">
        {title}
      </Text>
      <Text className="text-sm text-muted dark:text-dark-muted text-center mt-2 leading-5">
        {message}
      </Text>
      {onRetry ? (
        <View className="mt-6">
          <AppButton
            label={retryLabel}
            onPress={onRetry}
            iconName="refresh"
            variant="secondary"
          />
        </View>
      ) : null}
    </View>
  );
}