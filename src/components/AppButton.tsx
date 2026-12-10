import React, { useCallback } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';

export type AppButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';

export interface AppButtonProps {
  label: string;
  onPress: () => void;
  variant?: AppButtonVariant;
  iconName?: string;
  iconSize?: number;
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

const VARIANT_CONTAINER: Record<AppButtonVariant, string> = {
  primary: 'bg-primary dark:bg-primary',
  secondary: 'bg-border dark:bg-dark-border',
  danger: 'bg-danger dark:bg-danger',
  ghost: 'bg-transparent',
};

const VARIANT_TEXT: Record<AppButtonVariant, string> = {
  primary: 'text-white dark:text-white',
  secondary: 'text-text dark:text-dark-text',
  danger: 'text-white dark:text-white',
  ghost: 'text-primary dark:text-primary',
};

const SIZE_CONTAINER: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'px-3 py-2 rounded-lg',
  md: 'px-4 py-3 rounded-xl',
  lg: 'px-5 py-4 rounded-2xl',
};

const SIZE_TEXT: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'text-sm font-medium',
  md: 'text-base font-semibold',
  lg: 'text-lg font-semibold',
};

export default function AppButton({
  label,
  onPress,
  variant = 'primary',
  iconName,
  iconSize = 18,
  loading = false,
  disabled = false,
  fullWidth = false,
  size = 'md',
}: AppButtonProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const isDisabled = disabled || loading;

  const handlePress = useCallback((): void => {
    if (!isDisabled) {
      onPress();
    }
  }, [isDisabled, onPress]);

  const iconColor = variant === 'primary' || variant === 'danger'
    ? '#FFFFFF'
    : variant === 'ghost'
      ? '#2563EB'
      : isDark
        ? '#F1F5F9'
        : '#0F172A';

  return (
    <Pressable
      onPress={handlePress}
      disabled={isDisabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      className={[
        'flex-row items-center justify-center',
        VARIANT_CONTAINER[variant],
        SIZE_CONTAINER[size],
        fullWidth ? 'w-full' : 'self-start',
        isDisabled ? 'opacity-50' : 'active:opacity-80',
      ].join(' ')}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'danger' ? '#FFFFFF' : iconColor}
        />
      ) : (
        <View className="flex-row items-center justify-center">
          {iconName ? (
            <Ionicons
              name={iconName}
              size={iconSize}
              color={iconColor}
              style={{ marginRight: 8 }}
            />
          ) : null}
          <Text className={[VARIANT_TEXT[variant], SIZE_TEXT[size]].join(' ')}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}