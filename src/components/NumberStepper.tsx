import React, { useCallback } from 'react';
import { Pressable, Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';

export interface NumberStepperProps {
  label: string;
  description?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  disabled?: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export default function NumberStepper({
  label,
  description,
  value,
  onChange,
  min,
  max,
  step,
  unit,
  decimals = 0,
  disabled = false,
}: NumberStepperProps): React.ReactElement {
  const { isDark } = useAppTheme();
  const iconColor = disabled ? '#94A3B8' : isDark ? '#F1F5F9' : '#0F172A';

  const decrement = useCallback((): void => {
    if (disabled) {
      return;
    }
    const next = clamp(Number((value - step).toFixed(decimals)), min, max);
    onChange(next);
  }, [decimals, disabled, max, min, onChange, step, value]);

  const increment = useCallback((): void => {
    if (disabled) {
      return;
    }
    const next = clamp(Number((value + step).toFixed(decimals)), min, max);
    onChange(next);
  }, [decimals, disabled, max, min, onChange, step, value]);

  const canDecrement = !disabled && value > min;
  const canIncrement = !disabled && value < max;

  return (
    <View className="bg-card dark:bg-dark-card rounded-xl border border-border dark:border-dark-border px-4 py-3 mb-2">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 mr-3">
          <Text className="text-sm font-semibold text-text dark:text-dark-text">{label}</Text>
          {description ? (
            <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">{description}</Text>
          ) : null}
        </View>
        <View className="flex-row items-center">
          <Pressable
            onPress={decrement}
            disabled={!canDecrement}
            accessibilityRole="button"
            accessibilityLabel={`Decrease ${label}`}
            className={[
              'w-9 h-9 rounded-lg items-center justify-center bg-background dark:bg-dark-bg border border-border dark:border-dark-border',
              canDecrement ? 'active:opacity-60' : 'opacity-40',
            ].join(' ')}
          >
            <Ionicons name="remove" size={18} color={iconColor} />
          </Pressable>
          <View className="min-w-20 items-center px-2">
            <Text className="text-base font-bold text-text dark:text-dark-text">
              {value.toFixed(decimals)}
              {unit ? <Text className="text-xs font-normal text-muted dark:text-dark-muted"> {unit}</Text> : null}
            </Text>
          </View>
          <Pressable
            onPress={increment}
            disabled={!canIncrement}
            accessibilityRole="button"
            accessibilityLabel={`Increase ${label}`}
            className={[
              'w-9 h-9 rounded-lg items-center justify-center bg-background dark:bg-dark-bg border border-border dark:border-dark-border',
              canIncrement ? 'active:opacity-60' : 'opacity-40',
            ].join(' ')}
          >
            <Ionicons name="add" size={18} color={iconColor} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}