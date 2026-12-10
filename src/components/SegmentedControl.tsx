import React from 'react';
import { Pressable, Text, View } from 'react-native';

export interface SegmentedOption<T extends string | number> {
  label: string;
  value: T;
}

export interface SegmentedControlProps<T extends string | number> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}

export default function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
}: SegmentedControlProps<T>): React.ReactElement {
  return (
    <View
      className={[
        'flex-row bg-border dark:bg-dark-border rounded-xl p-1',
        disabled ? 'opacity-50' : '',
      ].join(' ')}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={String(option.value)}
            onPress={() => {
              if (!disabled && !selected) {
                onChange(option.value);
              }
            }}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            className={[
              'flex-1 items-center justify-center py-2 px-2 rounded-lg',
              selected ? 'bg-card dark:bg-dark-card shadow-sm' : '',
            ].join(' ')}
          >
            <Text
              numberOfLines={1}
              className={[
                'text-xs font-medium',
                selected
                  ? 'text-text dark:text-dark-text'
                  : 'text-muted dark:text-dark-muted',
              ].join(' ')}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}