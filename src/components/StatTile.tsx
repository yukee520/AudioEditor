import React from 'react';
import { Text, View } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import { useAppTheme } from '@/hooks/useAppTheme';

export type StatTileTone = 'primary' | 'success' | 'danger' | 'muted';

export interface StatTileProps {
  label: string;
  value: string;
  iconName: string;
  tone?: StatTileTone;
}

const TONE_TEXT: Record<StatTileTone, string> = {
  primary: 'text-primary dark:text-primary',
  success: 'text-success dark:text-success',
  danger: 'text-danger dark:text-danger',
  muted: 'text-muted dark:text-dark-muted',
};

const TONE_BG: Record<StatTileTone, string> = {
  primary: 'bg-primary/10 dark:bg-primary/20',
  success: 'bg-success/10 dark:bg-success/20',
  danger: 'bg-danger/10 dark:bg-danger/20',
  muted: 'bg-border dark:bg-dark-border',
};

const TONE_ICON: Record<StatTileTone, string> = {
  primary: '#2563EB',
  success: '#10B981',
  danger: '#EF4444',
  muted: '#94A3B8',
};

export default function StatTile({
  label,
  value,
  iconName,
  tone = 'primary',
}: StatTileProps): React.ReactElement {
  return (
    <View className="flex-1 bg-card dark:bg-dark-card rounded-2xl border border-border dark:border-dark-border p-3">
      <View className={['w-9 h-9 rounded-full items-center justify-center mb-2', TONE_BG[tone]].join(' ')}>
        <Ionicons name={iconName} size={18} color={TONE_ICON[tone]} />
      </View>
      <Text className={['text-2xl font-bold', TONE_TEXT[tone]].join(' ')}>{value}</Text>
      <Text className="text-xs text-muted dark:text-dark-muted mt-1">{label}</Text>
    </View>
  );
}