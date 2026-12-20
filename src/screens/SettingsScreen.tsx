import React, { useCallback } from 'react';
import { Alert, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import type { ThemeMode } from '@/hooks/useAppTheme';
import type { BreathAttenuation, ProcessMode } from '@/types/process';
import { BREATH_ATTENUATION_OPTIONS, PROCESS_MODE_LABELS } from '@/types/process';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useSelectionStore } from '@/store/useSelectionStore';
import { getUploadDebugLog, clearUploadDebugLog } from '@/services/uploadService';
import { useAppTheme } from '@/hooks/useAppTheme';
import ScreenHeader from '@/components/ScreenHeader';
import SectionHeader from '@/components/SectionHeader';
import OptionRow from '@/components/OptionRow';
import SegmentedControl from '@/components/SegmentedControl';
import NumberStepper from '@/components/NumberStepper';
import AppButton from '@/components/AppButton';
import AppCard from '@/components/AppCard';

const THEME_OPTIONS: { label: string; value: ThemeMode }[] = [
  { label: 'System', value: 'system' },
  { label: 'Light', value: 'light' },
  { label: 'Dark', value: 'dark' },
];

const MODE_OPTIONS: { label: string; value: ProcessMode }[] = [
  { label: 'Normalize', value: 'normalize_only' },
  { label: 'Instrumental', value: 'instrumental' },
  { label: 'Full', value: 'full_pipeline' },
];

export default function SettingsScreen(): React.ReactElement {
  const queryClient = useQueryClient();
  const { mode } = useAppTheme();
  const themeMode = useSettingsStore((state) => state.themeMode);
  const setThemeMode = useSettingsStore((state) => state.setThemeMode);
  const defaultConfig = useSettingsStore((state) => state.defaultConfig);
  const updateDefaultField = useSettingsStore((state) => state.updateDefaultField);
  const setDefaultBreathAttenuation = useSettingsStore((state) => state.setDefaultBreathAttenuation);
  const autoRefreshTasks = useSettingsStore((state) => state.autoRefreshTasks);
  const setAutoRefreshTasks = useSettingsStore((state) => state.setAutoRefreshTasks);
  const resetDefaults = useSettingsStore((state) => state.resetDefaults);
  const clearSelection = useSelectionStore((state) => state.clear);

  const handleResetDefaults = useCallback((): void => {
    Alert.alert('Reset defaults', 'Restore the default processing settings?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Reset',
        style: 'destructive',
        onPress: (): void => {
          resetDefaults();
          Toast.show({ type: 'success', text1: 'Defaults restored' });
        },
      },
    ]);
  }, [resetDefaults]);

  const handleClearCache = useCallback((): void => {
    Alert.alert('Clear cached data', 'This clears cached tasks and reports from memory. Remote data is not deleted.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear',
        style: 'destructive',
        onPress: (): void => {
          queryClient.clear();
          clearSelection();
          Toast.show({ type: 'success', text1: 'Cache cleared' });
        },
      },
    ]);
  }, [clearSelection, queryClient]);

  const handleShowUploadLog = useCallback(async (): Promise<void> => {
    const log = await getUploadDebugLog();
    Alert.alert(
      'Upload debug log',
      log.trim().length > 0 ? log.slice(0, 4000) : '(empty)',
      [
        {
          text: 'Clear',
          style: 'destructive',
          onPress: (): void => {
            void clearUploadDebugLog();
            Toast.show({ type: 'success', text1: 'Log cleared' });
          },
        },
        { text: 'OK', style: 'cancel' },
      ],
    );
  }, []);

  const breathOptions = BREATH_ATTENUATION_OPTIONS.map((value) => ({
    label: `-${value} dB`,
    value,
  }));

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Settings" subtitle="Preferences and defaults" />
      <ScrollView contentContainerClassName="px-4 pt-4 pb-8" showsVerticalScrollIndicator={false}>
        <SectionHeader title="Appearance" />
        <View className="mb-2">
          <SegmentedControl<ThemeMode> options={THEME_OPTIONS} value={themeMode} onChange={setThemeMode} />
        </View>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Current appearance: {mode === 'system' ? 'system' : mode}
        </Text>

        <SectionHeader title="Default processing" />
        <View className="mb-2">
          <Text className="text-sm font-semibold text-text dark:text-dark-text mb-2">Mode</Text>
          <SegmentedControl<ProcessMode>
            options={MODE_OPTIONS}
            value={defaultConfig.mode}
            onChange={(value) => updateDefaultField('mode', value)}
          />
        </View>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Default mode: {PROCESS_MODE_LABELS[defaultConfig.mode]}
        </Text>
        <NumberStepper
          label="Target loudness"
          value={defaultConfig.targetLufs}
          onChange={(value) => updateDefaultField('targetLufs', value)}
          min={-30}
          max={-5}
          step={0.5}
          unit="LUFS"
          decimals={1}
        />
        <NumberStepper
          label="True peak ceiling"
          value={defaultConfig.truePeakDb}
          onChange={(value) => updateDefaultField('truePeakDb', value)}
          min={-6}
          max={0}
          step={0.5}
          unit="dBTP"
          decimals={1}
        />
        <NumberStepper
          label="Bitrate"
          value={defaultConfig.outputBitrateKbps}
          onChange={(value) => updateDefaultField('outputBitrateKbps', value)}
          min={128}
          max={320}
          step={32}
          unit="kbps"
        />
        <OptionRow
          label="Suppress breath sounds by default"
          type="switch"
          value={defaultConfig.suppressBreath}
          onValueChange={(value) => updateDefaultField('suppressBreath', value)}
          iconName="mic-outline"
        />
        <View className="mb-2">
          <Text className="text-sm font-semibold text-text dark:text-dark-text mb-2">Breath attenuation</Text>
          <SegmentedControl<BreathAttenuation>
            options={breathOptions}
            value={defaultConfig.breathAttenuation}
            onChange={setDefaultBreathAttenuation}
          />
        </View>

        <SectionHeader title="Tasks" />
        <OptionRow
          label="Auto-refresh task queue"
          description="Poll active tasks for progress updates"
          type="switch"
          value={autoRefreshTasks}
          onValueChange={setAutoRefreshTasks}
          iconName="sync-outline"
        />

        <SectionHeader title="Diagnostics" />
        <AppCard className="mb-3">
          <Text className="text-xs text-muted dark:text-dark-muted leading-5">
            View the background UploadService log. Useful when tasks stay queued or fail silently.
          </Text>
        </AppCard>
        <AppButton
          label="Show upload debug log"
          onPress={() => void handleShowUploadLog()}
          variant="secondary"
          iconName="bug-outline"
          fullWidth
        />

        <SectionHeader title="Data" />
        <AppButton label="Clear cached data" onPress={handleClearCache} variant="secondary" iconName="trash-outline" fullWidth />
        <View className="mt-2">
          <AppButton label="Reset defaults" onPress={handleResetDefaults} variant="ghost" iconName="refresh-outline" fullWidth />
        </View>

        <SectionHeader title="About" />
        <AppCard>
          <Text className="text-sm font-semibold text-text dark:text-dark-text">Audio Processor</Text>
          <Text className="text-xs text-muted dark:text-dark-muted mt-1">Version 1.0.0</Text>
          <Text className="text-xs text-muted dark:text-dark-muted mt-2 leading-5">
            Batch loudness normalization, vocal separation, breath suppression and m4a export.
          </Text>
        </AppCard>
      </ScrollView>
    </SafeAreaView>
  );
          }
