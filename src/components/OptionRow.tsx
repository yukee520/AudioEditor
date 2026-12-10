import React from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface OptionRowProps {
  label: string;
  description?: string;
  iconName?: string;
  type?: 'switch' | 'nav' | 'static';
  value?: boolean;
  onValueChange?: (value: boolean) => void;
  onPress?: () => void;
  rightText?: string;
  disabled?: boolean;
  destructive?: boolean;
}

export default function OptionRow({
  label,
  description,
  iconName,
  type = 'static',
  value = false,
  onValueChange,
  onPress,
  rightText,
  disabled = false,
  destructive = false,
}: OptionRowProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = destructive ? '#EF4444' : isDark ? '#F1F5F9' : '#0F172A';
  const chevronColor = isDark ? '#64748B' : '#94A3B8';

  const content = (
    <View
      className={[
        'flex-row items-center bg-card dark:bg-dark-card rounded-xl border border-border dark:border-dark-border px-4 py-3 mb-2',
        disabled ? 'opacity-50' : '',
      ].join(' ')}
    >
      {iconName ? (
        <View className="w-8 h-8 rounded-lg items-center justify-center bg-background dark:bg-dark-bg mr-3">
          <Ionicons name={iconName} size={18} color={iconColor} />
        </View>
      ) : null}
      <View className="flex-1 mr-2">
        <Text
          className={[
            'text-sm font-semibold',
            destructive ? 'text-danger dark:text-danger' : 'text-text dark:text-dark-text',
          ].join(' ')}
        >
          {label}
        </Text>
        {description ? (
          <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">{description}</Text>
        ) : null}
      </View>
      {rightText ? (
        <Text className="text-sm text-muted dark:text-dark-muted mr-2">{rightText}</Text>
      ) : null}
      {type === 'switch' ? (
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ false: isDark ? '#334155' : '#E2E8F0', true: '#2563EB' }}
          thumbColor="#FFFFFF"
          ios_backgroundColor={isDark ? '#334155' : '#E2E8F0'}
        />
      ) : null}
      {type === 'nav' ? (
        <Ionicons name="chevron-forward" size={18} color={chevronColor} />
      ) : null}
    </View>
  );

  if (type === 'nav' && onPress) {
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        className="active:opacity-80"
      >
        {content}
      </Pressable>
    );
  }

  return content;
}