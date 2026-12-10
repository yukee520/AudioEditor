import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useQueryClient } from '@tanstack/react-query';
import { useMutation } from '@tanstack/react-query';
import Toast from 'react-native-toast-message';
import type { RootStackParamList } from '@/types/navigation';
import type { BreathAttenuation, ProcessMode } from '@/types/process';
import {
  BREATH_ATTENUATION_OPTIONS,
  PROCESS_MODE_DESCRIPTIONS,
  PROCESS_MODE_LABELS,
} from '@/types/process';
import { createTask } from '@/api/tasks';
import { TASKS_QUERY_KEY } from '@/hooks/useTasks';
import { useFileSelection } from '@/hooks/useFileSelection';
import { useProcessConfig } from '@/hooks/useProcessConfig';
import { useSettingsStore } from '@/store/useSettingsStore';
import { useTaskDraftStore } from '@/store/useTaskDraftStore';
import { getErrorMessage } from '@/utils/error';
import { formatBytes } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import SectionHeader from '@/components/SectionHeader';
import AppButton from '@/components/AppButton';
import AppCard from '@/components/AppCard';
import SegmentedControl from '@/components/SegmentedControl';
import NumberStepper from '@/components/NumberStepper';
import OptionRow from '@/components/OptionRow';
import EmptyState from '@/components/EmptyState';
import LoadingOverlay from '@/components/LoadingOverlay';

type ProcessConfigNavigation = NativeStackNavigationProp<RootStackParamList, 'ProcessConfig'>;

const MODE_OPTIONS: { label: string; value: ProcessMode }[] = [
  { label: 'Normalize', value: 'normalize_only' },
  { label: 'Instrumental', value: 'instrumental' },
  { label: 'Full', value: 'full_pipeline' },
];

const SAMPLE_RATE_OPTIONS: { label: string; value: number }[] = [
  { label: '44.1 kHz', value: 44100 },
  { label: '48 kHz', value: 48000 },
];

export default function ProcessConfigScreen(): React.ReactElement {
  const navigation = useNavigation<ProcessConfigNavigation>();
  const queryClient = useQueryClient();
  const defaultConfig = useSettingsStore((state) => state.defaultConfig);
  const { files, count, totalSizeBytes, clear } = useFileSelection();
  const setDraft = useTaskDraftStore((state) => state.setFiles);
  const {
    config,
    validation,
    setMode,
    setTargetLufs,
    setTruePeakDb,
    setLoudnessRange,
    setSuppressBreath,
    setBreathAttenuation,
    setOutputBitrateKbps,
    setSampleRateHz,
    setHighQualitySeparation,
  } = useProcessConfig(defaultConfig);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const mutation = useMutation({
    mutationFn: async (): Promise<number> => {
      let created = 0;
      for (const file of files) {
        await createTask({
          fileName: file.name,
          sourceUri: file.uri,
          config,
        });
        created += 1;
      }
      return created;
    },
    onSuccess: (created: number): void => {
      void queryClient.invalidateQueries({ queryKey: TASKS_QUERY_KEY });
      clear();
      Toast.show({
        type: 'success',
        text1: 'Batch queued',
        text2: `${created} task${created === 1 ? '' : 's'} added to the queue.`,
      });
      navigation.popToTop();
    },
    onError: (error: unknown): void => {
      Toast.show({
        type: 'error',
        text1: 'Could not queue batch',
        text2: getErrorMessage(error),
      });
    },
    onSettled: (): void => {
      setIsSubmitting(false);
    },
  });

  const handleBack = useCallback((): void => {
    navigation.goBack();
  }, [navigation]);

  const handleSubmit = useCallback((): void => {
    if (files.length === 0) {
      Toast.show({ type: 'error', text1: 'No files', text2: 'Please select at least one audio file.' });
      return;
    }
    if (!validation.isValid) {
      Toast.show({
        type: 'error',
        text1: 'Invalid settings',
        text2: validation.errors[0] ?? 'Please review your settings.',
      });
      return;
    }
    setDraft(files);
    setIsSubmitting(true);
    mutation.mutate();
  }, [files, mutation, setDraft, validation.errors, validation.isValid]);

  const breathOptions = useMemo(
    () =>
      BREATH_ATTENUATION_OPTIONS.map((value) => ({
        label: `-${value} dB`,
        value,
      })),
    [],
  );

  const showSeparation = config.mode !== 'normalize_only';

  const renderHeader = (): React.ReactElement => (
    <View>
      <AppCard className="mb-2">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">
          {count} file{count === 1 ? '' : 's'} selected
        </Text>
        <Text className="text-xs text-muted dark:text-dark-muted mt-1">
          {formatBytes(totalSizeBytes)} · Estimated output: m4a
        </Text>
      </AppCard>

      <SectionHeader title="Processing mode" />
      <SegmentedControl<ProcessMode>
        options={MODE_OPTIONS}
        value={config.mode}
        onChange={setMode}
      />
      <Text className="text-xs text-muted dark:text-dark-muted mt-2 mb-1">
        {PROCESS_MODE_DESCRIPTIONS[config.mode]}
      </Text>

      <SectionHeader title="Loudness normalization" />
      <NumberStepper
        label="Target loudness"
        description="Integrated loudness target (EBU R128)"
        value={config.targetLufs}
        onChange={setTargetLufs}
        min={-30}
        max={-5}
        step={0.5}
        unit="LUFS"
        decimals={1}
      />
      <NumberStepper
        label="True peak ceiling"
        description="Maximum allowed true peak"
        value={config.truePeakDb}
        onChange={setTruePeakDb}
        min={-6}
        max={0}
        step={0.5}
        unit="dBTP"
        decimals={1}
      />
      <NumberStepper
        label="Loudness range"
        description="Loudness range target"
        value={config.loudnessRange}
        onChange={setLoudnessRange}
        min={1}
        max={20}
        step={1}
        unit="LU"
      />

      {showSeparation ? (
        <>
          <SectionHeader title="Source separation" />
          <OptionRow
            label="High quality separation"
            description="Use htdemucs_ft (slower, better quality)"
            type="switch"
            value={config.highQualitySeparation}
            onValueChange={setHighQualitySeparation}
            iconName="layers-outline"
          />
          <OptionRow
            label="Suppress breath sounds"
            description="Attenuate breaths on the retained vocals track"
            type="switch"
            value={config.suppressBreath}
            onValueChange={setSuppressBreath}
            iconName="mic-outline"
          />
          {config.suppressBreath ? (
            <View className="mb-2">
              <SegmentedControl<BreathAttenuation>
                options={breathOptions}
                value={config.breathAttenuation}
                onChange={setBreathAttenuation}
              />
            </View>
          ) : null}
        </>
      ) : null}

      <SectionHeader title="Output" />
      <NumberStepper
        label="Bitrate"
        description="AAC output bitrate"
        value={config.outputBitrateKbps}
        onChange={setOutputBitrateKbps}
        min={128}
        max={320}
        step={32}
        unit="kbps"
      />
      <View className="mb-2">
        <Text className="text-sm font-semibold text-text dark:text-dark-text mb-2">Sample rate</Text>
        <SegmentedControl<number>
          options={SAMPLE_RATE_OPTIONS}
          value={config.sampleRateHz}
          onChange={setSampleRateHz}
        />
      </View>

      {!validation.isValid ? (
        <View className="bg-danger/10 dark:bg-danger/20 rounded-xl p-3 mt-2">
          {validation.errors.map((error) => (
            <Text key={error} className="text-xs text-danger dark:text-danger">
              • {error}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );

  if (files.length === 0) {
    return (
      <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
        <ScreenHeader title="Configure processing" onBack={handleBack} />
        <EmptyState
          iconName="folder-open-outline"
          title="No files selected"
          description="Go back and pick audio files before configuring the batch."
          actionLabel="Pick files"
          onActionPress={handleBack}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Configure processing" subtitle={PROCESS_MODE_LABELS[config.mode]} onBack={handleBack} />
      <FlatList
        data={[0]}
        keyExtractor={(item) => String(item)}
        renderItem={() => null}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={
          <View className="pt-4">
            <AppButton
              label={count > 1 ? `Queue ${count} tasks` : 'Queue task'}
              onPress={handleSubmit}
              iconName="play-circle-outline"
              fullWidth
              size="lg"
              disabled={!validation.isValid || isSubmitting}
            />
          </View>
        }
        contentContainerClassName="px-4 pb-8"
      />
      <LoadingOverlay visible={isSubmitting} message="Creating tasks…" />
    </SafeAreaView>
  );
}