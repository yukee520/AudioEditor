import React, { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Toast from 'react-native-toast-message';
import type { RootStackParamList } from '@/types/navigation';
import type { NarrationMarker, TimeRange } from '@/types/narration';
import { getTotalNarrationMs, isValidTimeRange, sortRanges } from '@/types/narration';
import { muteAndMix } from '@/api/tasks';
import { getErrorMessage } from '@/utils/error';
import { generateId } from '@/utils/id';
import { formatDuration } from '@/utils/format';
import { useAppTheme } from '@/hooks/useAppTheme';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import SectionHeader from '@/components/SectionHeader';
import TimeRangeRow from '@/components/TimeRangeRow';
import EmptyState from '@/components/EmptyState';
import LoadingOverlay from '@/components/LoadingOverlay';

type NarrationNavigation = NativeStackNavigationProp<RootStackParamList, 'NarrationMarker'>;
type NarrationRoute = RouteProp<RootStackParamList, 'NarrationMarker'>;

function parseSeconds(input: string): number | null {
  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const asNumber = Number(trimmed.replace(',', '.'));
  if (!Number.isFinite(asNumber) || asNumber < 0) {
    return null;
  }
  return Math.round(asNumber * 1000);
}

export default function NarrationMarkerScreen(): React.ReactElement {
  const navigation = useNavigation<NarrationNavigation>();
  const route = useRoute<NarrationRoute>();
  const { isDark } = useAppTheme();
  const { audioFile, existingMarker, jobId } = route.params;

  const [ranges, setRanges] = useState<TimeRange[]>(() =>
    existingMarker ? sortRanges(existingMarker.ranges) : [],
  );
  const [startInput, setStartInput] = useState<string>('');
  const [endInput, setEndInput] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const inputBg = isDark
    ? 'bg-dark-bg border-dark-border text-dark-text'
    : 'bg-background border-border text-text';

  const totalNarrationMs = useMemo<number>(() => getTotalNarrationMs(ranges), [ranges]);

  const handleBack = useCallback((): void => {
    navigation.goBack();
  }, [navigation]);

  const handleAddRange = useCallback((): void => {
    const startMs = parseSeconds(startInput);
    const endMs = parseSeconds(endInput);

    if (startMs === null || endMs === null) {
      Toast.show({
        type: 'error',
        text1: 'Invalid time',
        text2: 'Enter start and end times in seconds, e.g. 12.5',
      });
      return;
    }

    const candidate: TimeRange = {
      id: generateId('range'),
      startMs,
      endMs,
    };

    if (!isValidTimeRange(candidate)) {
      Toast.show({
        type: 'error',
        text1: 'Invalid range',
        text2: 'End time must be greater than start time.',
      });
      return;
    }

    if (audioFile.durationMs !== null && endMs > audioFile.durationMs) {
      Toast.show({
        type: 'error',
        text1: 'Out of bounds',
        text2: `The file is only ${formatDuration(audioFile.durationMs)} long.`,
      });
      return;
    }

    const overlaps = ranges.some(
      (range) => startMs < range.endMs && endMs > range.startMs,
    );
    if (overlaps) {
      Toast.show({
        type: 'error',
        text1: 'Overlapping range',
        text2: 'This narration segment overlaps an existing one.',
      });
      return;
    }

    setRanges((current) => sortRanges([...current, candidate]));
    setStartInput('');
    setEndInput('');
  }, [audioFile.durationMs, endInput, ranges, startInput]);

  const handleRemoveRange = useCallback((id: string): void => {
    setRanges((current) => current.filter((range) => range.id !== id));
  }, []);

  const handleSave = useCallback(async (): Promise<void> => {
    if (ranges.length === 0) {
      Alert.alert('No segments', 'Add at least one narration segment before saving.', [
        { text: 'OK', style: 'cancel' },
      ]);
      return;
    }
    setIsSaving(true);
    try {
      const result = await muteAndMix(jobId, ranges, false);
      const marker: NarrationMarker = {
        fileName: audioFile.name,
        sourceUri: audioFile.uri,
        ranges,
        updatedAt: Date.now(),
      };
      Toast.show({
        type: 'success',
        text1: 'Processing complete',
        text2: `${marker.ranges.length} segment${marker.ranges.length === 1 ? '' : 's'} muted. Final m4a is ready.`,
      });
      Alert.alert(
        'Output ready',
        result.outputUrl,
        [{ text: 'OK', onPress: () => navigation.goBack() }],
      );
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Processing failed',
        text2: getErrorMessage(error),
      });
    } finally {
      setIsSaving(false);
    }
  }, [audioFile.name, audioFile.uri, jobId, navigation, ranges]);

  const renderHeader = (): React.ReactElement => (
    <View>
      <AppCard className="mb-3">
        <Text numberOfLines={1} className="text-sm font-semibold text-text dark:text-dark-text">
          {audioFile.name}
        </Text>
        <Text className="text-xs text-muted dark:text-dark-muted mt-1">
          Duration {formatDuration(audioFile.durationMs)} · {ranges.length} segment
          {ranges.length === 1 ? '' : 's'} · {formatDuration(totalNarrationMs)} marked
        </Text>
      </AppCard>

      <SectionHeader title="Add narration segment" />
      <AppCard className="mb-3">
        <View className="flex-row gap-3">
          <View className="flex-1">
            <Text className="text-xs text-muted dark:text-dark-muted mb-1">Start (seconds)</Text>
            <TextInput
              value={startInput}
              onChangeText={setStartInput}
              keyboardType="decimal-pad"
              placeholder="0.0"
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              className={['border rounded-xl px-3 py-2 text-sm', inputBg].join(' ')}
            />
          </View>
          <View className="flex-1">
            <Text className="text-xs text-muted dark:text-dark-muted mb-1">End (seconds)</Text>
            <TextInput
              value={endInput}
              onChangeText={setEndInput}
              keyboardType="decimal-pad"
              placeholder="0.0"
              placeholderTextColor={isDark ? '#64748B' : '#94A3B8'}
              className={['border rounded-xl px-3 py-2 text-sm', inputBg].join(' ')}
            />
          </View>
        </View>
        <View className="mt-3">
          <AppButton label="Add segment" onPress={handleAddRange} iconName="add" fullWidth />
        </View>
      </AppCard>

      <SectionHeader title="Marked segments" />
    </View>
  );

  const renderEmpty = (): React.ReactElement => (
    <EmptyState
      iconName="time-outline"
      title="No segments yet"
      description="Enter a start and end time above to mark a narration segment."
    />
  );

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Mark narration" subtitle="Manual narration segments" onBack={handleBack} />
      <FlatList<TimeRange>
        data={ranges}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <TimeRangeRow range={item} onRemove={handleRemoveRange} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={
          ranges.length > 0 ? (
            <View className="pt-4">
              <AppButton
                label="Save segments & mix"
                onPress={() => {
                  void handleSave();
                }}
                iconName="checkmark-circle-outline"
                fullWidth
                size="lg"
              />
            </View>
          ) : null
        }
        contentContainerClassName="px-4 pt-4 pb-8"
      />
      <LoadingOverlay visible={isSaving} message="Muting narration and mixing…" />
    </SafeAreaView>
  );
}
