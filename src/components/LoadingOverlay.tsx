import React from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface LoadingOverlayProps {
  visible: boolean;
  message?: string;
}

export default function LoadingOverlay({
  visible,
  message,
}: LoadingOverlayProps): React.ReactElement | null {
  const { isDark } = useAppTheme();

  if (!visible) {
    return null;
  }

  return (
    <View className="absolute inset-0 items-center justify-center bg-black/40 dark:bg-black/60 z-50">
      <View className="bg-card dark:bg-dark-card rounded-2xl px-6 py-5 items-center border border-border dark:border-dark-border">
        <ActivityIndicator size="large" color={isDark ? '#F1F5F9' : '#2563EB'} />
        {message ? (
          <Text className="text-sm text-text dark:text-dark-text mt-3 text-center">
            {message}
          </Text>
        ) : null}
      </View>
    </View>
  );
}