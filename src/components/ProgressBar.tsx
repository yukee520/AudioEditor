import React from 'react';
import { View } from 'react-native';

export interface ProgressBarProps {
  percent: number;
  indeterminate?: boolean;
  tone?: 'primary' | 'success' | 'danger';
  height?: 'sm' | 'md';
}

const TONE_FILL: Record<'primary' | 'success' | 'danger', string> = {
  primary: 'bg-primary dark:bg-primary',
  success: 'bg-success dark:bg-success',
  danger: 'bg-danger dark:bg-danger',
};

const HEIGHT_CLASS: Record<'sm' | 'md', string> = {
  sm: 'h-1.5',
  md: 'h-2.5',
};

export default function ProgressBar({
  percent,
  indeterminate = false,
  tone = 'primary',
  height = 'sm',
}: ProgressBarProps): React.ReactElement {
  const clamped = Math.max(0, Math.min(100, percent));
  return (
    <View
      className={[
        'w-full rounded-full overflow-hidden bg-border dark:bg-dark-border',
        HEIGHT_CLASS[height],
      ].join(' ')}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: indeterminate ? undefined : Math.round(clamped) }}
    >
      <View
        className={[TONE_FILL[tone], 'h-full rounded-full', indeterminate ? 'w-1/3 opacity-70' : ''].join(' ')}
        style={indeterminate ? undefined : { width: `${clamped}%` }}
      />
    </View>
  );
}