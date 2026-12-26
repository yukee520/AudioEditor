import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import TrackPlayer, { useProgress, State, usePlaybackState } from 'react-native-track-player';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import RNFS from 'react-native-fs';
import type { RootStackParamList } from '@/types/navigation';
import type { TimeRange } from '@/types/narration';
import type { AutoSpeechRange } from '@/api/jobs';
import {
  muteAndMix,
  previewMix,
  type MixOptions,
  type ReverbLevel,
  type CompressionLevel,
} from '@/api/tasks';
import { removeServiceJob } from '@/services/uploadService';
import { getErrorMessage } from '@/utils/error';
import { useJobStore } from '@/store/useJobStore';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import SectionHeader from '@/components/SectionHeader';
import SegmentedControl from '@/components/SegmentedControl';
import NumberStepper from '@/components/NumberStepper';
import LoadingOverlay from '@/components/LoadingOverlay';
import TimelineSelector, { type TimelineSegment } from '@/components/TimelineSelector';

type Nav = NativeStackNavigationProp<RootStackParamList, 'NarrationMarker'>;
type Route = RouteProp<RootStackParamList, 'NarrationMarker'>;

type SegmentKind = 'narration' | 'breath';
interface ReviewSegment extends TimeRange {
  kind: SegmentKind;
  isAutoDetected: boolean;
}

type PresetName = 'music' | 'reading';

const PRESETS: Record<PresetName, MixOptions> = {
  music: {
    loudnessTarget: -14,
    reverbLevel: 'light',
    mixBalanceDb: 0,
    compression: 'light',
    brightnessDb: 1,
    truePeak: -1.5,
  },
  reading: {
    loudnessTarget: -16,
    reverbLevel: 'none',
    mixBalanceDb: 0,
    compression: 'light',
    brightnessDb: 0,
    truePeak: -1.5,
  },
};

const LOUDNESS_OPTIONS = [
  { label: '-16', value: -16 },
  { label: '-14', value: -14 },
  { label: '-12', value: -12 },
];

const REVERB_OPTIONS: { label: string; value: ReverbLevel }[] = [
  { label: 'None', value: 'none' },
  { label: 'Light', value: 'light' },
  { label: 'Medium', value: 'medium' },
];

const COMPRESSION_OPTIONS: { label: string; value: CompressionLevel }[] = [
  { label: 'Off', value: 'off' },
  { label: 'Light', value: 'light' },
  { label: 'Medium', value: 'medium' },
];

const TRUE_PEAK_OPTIONS = [
  { label: '-1.5 dBTP', value: -1.5 },
  { label: '-1.0 dBTP', value: -1.0 },
];

export default function NarrationMarkerScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { jobId, vocalsUrl, audioFile } = route.params;
  const updateJob = useJobStore((s) => s.updateJob);
  const job = useJobStore((s) => s.getJob(jobId));

  const [segments, setSegments] = useState<ReviewSegment[]>([]);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [markingStart, setMarkingStart] = useState<number | null>(null);
  const [markKind, setMarkKind] = useState<SegmentKind>('narration');
  const [mixOptions, setMixOptions] = useState<MixOptions>(PRESETS.music);
  const [preset, setPreset] = useState<PresetName>('music');
  const hasLoaded = useRef(false);

  const progress = useProgress();
  const playerState = usePlaybackState();

  useEffect(() => {
    const setup = async () => {
      try { await TrackPlayer.setupPlayer(); } catch {}
    };
    void setup();
    return () => { void TrackPlayer.pause(); };
  }, []);

  useEffect(() => {
    const load = async () => {
      if (!vocalsUrl) return;
      try {
        await TrackPlayer.reset();
        await TrackPlayer.add({ id: jobId, url: vocalsUrl, title: audioFile.name, artist: 'Vocals' });
      } catch (e) { console.log('[NM] player error', e); }
    };
    void load();
  }, [jobId, vocalsUrl, audioFile.name]);

  useEffect(() => {
    if (!hasLoaded.current && job?.autoSpeechRanges) {
      setSegments(
        job.autoSpeechRanges.map((r: AutoSpeechRange, i) => ({
          id: `auto_${i}`, startMs: r.startMs, endMs: r.endMs,
          kind: 'narration' as SegmentKind, isAutoDetected: true,
        })),
      );
      hasLoaded.current = true;
    }
  }, [job]);

  useEffect(() => {
    const posMs = Number.isFinite(progress.position) ? Math.round(progress.position * 1000) : 0;
    setCurrentMs(posMs);
    if (Number.isFinite(progress.duration) && progress.duration > 0) {
      setDurationMs(Math.round(progress.duration * 1000));
    }
  }, [progress.position, progress.duration]);

  const handlePlayPause = useCallback(async () => {
    if (playerState.state === State.Playing) await TrackPlayer.pause();
    else await TrackPlayer.play();
  }, [playerState.state]);

  const handleSeek = useCallback(async (ms: number) => {
    await TrackPlayer.seekTo(ms / 1000);
  }, []);

  const handleAddSegment = useCallback((startMs: number, endMs: number, kind: SegmentKind) => {
    const seg: ReviewSegment = {
      id: `manual_${Date.now()}`,
      startMs,
      endMs,
      kind,
      isAutoDetected: false,
    };
    setSegments((prev) => [...prev, seg].sort((a, b) => a.startMs - b.startMs));
    Toast.show({ type: 'success', text1: `Added ${kind} segment` });
  }, []);

  const handleUpdateSegment = useCallback((id: string, patch: Partial<TimelineSegment>) => {
    setSegments((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    );
  }, []);

  const handleRemoveSegment = useCallback((id: string) => {
    setSegments((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleMarkStart = useCallback(() => {
    setMarkingStart(currentMs);
  }, [currentMs]);

  const handleMarkEnd = useCallback(() => {
    if (markingStart === null) return;
    const startMs = Math.min(markingStart, currentMs);
    const endMs = Math.max(markingStart, currentMs);
    if (endMs - startMs >= 200) {
      handleAddSegment(startMs, endMs, markKind);
    }
    setMarkingStart(null);
  }, [currentMs, handleAddSegment, markKind, markingStart]);

  const collectRanges = useCallback((): TimeRange[] => {
    const narrationRanges = segments
      .filter((s) => s.kind === 'narration')
      .map(({ id, startMs, endMs }) => ({ id, startMs, endMs }));
    const breathRanges = segments
      .filter((s) => s.kind === 'breath')
      .map(({ id, startMs, endMs }) => ({ id, startMs, endMs }));
    return [...narrationRanges, ...breathRanges];
  }, [segments]);

  const applyPreset = useCallback((name: PresetName) => {
    setPreset(name);
    setMixOptions(PRESETS[name]);
  }, []);

  const handlePreview = useCallback(async () => {
    if (!job) return;
    const mixId = job.mergedId ?? job.jobId;
    setIsPreviewing(true);
    try {
      const ranges = collectRanges();
      const result = await previewMix(mixId, ranges, mixOptions);
      try {
        await TrackPlayer.reset();
        await TrackPlayer.add({
          id: `preview_${Date.now()}`,
          url: result.outputUrl,
          title: `${audioFile.name} (preview)`,
          artist: 'Preview',
        });
        await TrackPlayer.play();
      } catch (e) {
        console.log('[NM] preview play error', e);
      }
      Toast.show({ type: 'success', text1: 'Preview ready', text2: 'Playing mixed preview.' });
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Preview failed', text2: getErrorMessage(e) });
    } finally {
      setIsPreviewing(false);
    }
  }, [audioFile.name, collectRanges, job, mixOptions]);

  const handleConfirm = useCallback(async () => {
    if (!job || !job.accompanimentUrl || !vocalsUrl) {
      Alert.alert('Missing stems', 'Cannot process without vocal and accompaniment tracks.');
      return;
    }
    const mixId = job.mergedId ?? job.jobId;
    setIsConfirming(true);
    try {
      const allRanges = collectRanges();
      const result = await muteAndMix(mixId, allRanges, true, mixOptions);
      updateJob(jobId, {
        status: 'completed',
        outputUrl: result.outputUrl,
        ranges: allRanges,
      });
      try {
        await removeServiceJob(jobId);
        if (job.mergedId) {
          await removeServiceJob(job.mergedId);
        }
      } catch {}
      try {
        const localDir = `${RNFS.DocumentDirectoryPath}/job_${mixId}`;
        if (await RNFS.exists(localDir)) {
          await RNFS.unlink(localDir);
        }
      } catch {}
      Toast.show({ type: 'success', text1: 'Complete', text2: 'Final audio saved.' });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Failed', text2: getErrorMessage(e) });
    } finally {
      setIsConfirming(false);
    }
  }, [collectRanges, job, jobId, mixOptions, navigation, updateJob, vocalsUrl]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

  const renderHeader = () => (
    <View>
      <AppCard className="mb-4 mt-2">
        <Text className="text-center font-bold text-text dark:text-dark-text mb-3" numberOfLines={1}>
          {audioFile.name}
        </Text>

        <TimelineSelector
          durationMs={durationMs}
          currentMs={currentMs}
          segments={segments}
          onSeek={(ms) => void handleSeek(ms)}
          onUpdateSegment={handleUpdateSegment}
          onRemoveSegment={handleRemoveSegment}
        />

        <View className="flex-row items-center justify-center gap-4 mt-3">
          <Pressable
            onPress={() => void handleSeek(Math.max(0, currentMs - 5000))}
            className="w-12 h-12 rounded-full bg-muted/10 dark:bg-dark-border items-center justify-center"
          >
            <Ionicons name="play-back" size={20} color="#64748B" />
          </Pressable>
          <Pressable
            onPress={() => void handlePlayPause()}
            className="w-16 h-16 bg-primary/10 dark:bg-primary/20 rounded-full items-center justify-center"
          >
            <Ionicons
              name={playerState.state === State.Playing ? 'pause' : 'play'}
              size={32} color="#2563EB"
              style={{ marginLeft: playerState.state === State.Playing ? 0 : 4 }}
            />
          </Pressable>
          <Pressable
            onPress={() => void handleSeek(Math.min(durationMs, currentMs + 5000))}
            className="w-12 h-12 rounded-full bg-muted/10 dark:bg-dark-border items-center justify-center"
          >
            <Ionicons name="play-forward" size={20} color="#64748B" />
          </Pressable>
        </View>

        <View className="mt-2">
          <Text className="text-xs text-muted dark:text-dark-muted text-center">
            {fmt(currentMs / 1000)} / {fmt(durationMs / 1000)}
          </Text>
        </View>

        <View className="flex-row items-center justify-between mt-3">
          <View className="flex-row gap-2">
            <Pressable
              onPress={() => setMarkKind('narration')}
              className={[
                'px-3 py-1.5 rounded-lg border',
                markKind === 'narration'
                  ? 'bg-danger/20 border-danger'
                  : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
              ].join(' ')}
            >
              <Text className={markKind === 'narration' ? 'text-xs font-semibold text-danger' : 'text-xs text-muted dark:text-dark-muted'}>
                Narration
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setMarkKind('breath')}
              className={[
                'px-3 py-1.5 rounded-lg border',
                markKind === 'breath'
                  ? 'bg-warning/20 border-warning'
                  : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
              ].join(' ')}
            >
              <Text className={markKind === 'breath' ? 'text-xs font-semibold text-warning' : 'text-xs text-muted dark:text-dark-muted'}>
                Breath
              </Text>
            </Pressable>
          </View>

          <View className="flex-row gap-2">
            {markingStart === null ? (
              <Pressable
                onPress={handleMarkStart}
                className="px-3 py-1.5 rounded-lg border border-border dark:border-dark-border bg-card dark:bg-dark-card flex-row items-center active:opacity-60"
              >
                <Ionicons name="flag-outline" size={14} color="#64748B" />
                <Text className="text-xs text-muted dark:text-dark-muted ml-1">Set Start</Text>
              </Pressable>
            ) : (
              <Pressable
                onPress={handleMarkEnd}
                className="px-3 py-1.5 rounded-lg border border-danger bg-danger/20 flex-row items-center active:opacity-60"
              >
                <Ionicons name="stop-circle-outline" size={14} color="#EF4444" />
                <Text className="text-xs font-semibold text-danger ml-1">Set End</Text>
              </Pressable>
            )}
          </View>
        </View>

        {markingStart !== null ? (
          <View className="bg-danger/10 dark:bg-danger/20 rounded-lg px-3 py-2 mt-2">
            <Text className="text-xs text-danger dark:text-danger text-center">
              Marking {markKind} from {fmt(markingStart / 1000)}. Tap Set End at the end point.
            </Text>
          </View>
        ) : null}
      </AppCard>

      <SectionHeader title="Preset" />
      <AppCard className="mb-4">
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Pick a starting point, then fine-tune below.
        </Text>
        <View className="flex-row gap-2">
          <Pressable
            onPress={() => applyPreset('music')}
            className={[
              'flex-1 px-3 py-2 rounded-lg border items-center',
              preset === 'music'
                ? 'bg-primary/20 border-primary'
                : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
            ].join(' ')}
          >
            <Text className={preset === 'music' ? 'text-sm font-semibold text-primary' : 'text-sm text-text dark:text-dark-text'}>
              Music
            </Text>
            <Text className="text-xs text-muted dark:text-dark-muted mt-1 text-center">
              -14 LUFS · light reverb · +1 dB brightness
            </Text>
          </Pressable>
          <Pressable
            onPress={() => applyPreset('reading')}
            className={[
              'flex-1 px-3 py-2 rounded-lg border items-center',
              preset === 'reading'
                ? 'bg-primary/20 border-primary'
                : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
            ].join(' ')}
          >
            <Text className={preset === 'reading' ? 'text-sm font-semibold text-primary' : 'text-sm text-text dark:text-dark-text'}>
              Reading
            </Text>
            <Text className="text-xs text-muted dark:text-dark-muted mt-1 text-center">
              -16 LUFS · no reverb · flat brightness
            </Text>
          </Pressable>
        </View>
      </AppCard>

      <SectionHeader title="Mix settings" />

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">Loudness target</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Target integrated loudness of the final mix (overall volume, vocals + accompaniment together). -14 LUFS matches Spotify/Apple Music; -16 LUFS is calmer for readings; -12 LUFS is louder for phone speakers.
        </Text>
        <SegmentedControl<number>
          options={LOUDNESS_OPTIONS}
          value={mixOptions.loudnessTarget}
          onChange={(v) => setMixOptions((o) => ({ ...o, loudnessTarget: v }))}
        />
      </AppCard>

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">Reverb</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Adds a subtle room/echo to the vocal track only. "Light" adds gentle space (30 ms / 15%); "Medium" is fuller (40 ms / 20%). "None" keeps vocals completely dry.
        </Text>
        <SegmentedControl<ReverbLevel>
          options={REVERB_OPTIONS}
          value={mixOptions.reverbLevel}
          onChange={(v) => setMixOptions((o) => ({ ...o, reverbLevel: v }))}
        />
      </AppCard>

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">Vocal balance</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Relative level between vocals and accompaniment. Positive values raise the vocals and lower the accompaniment; negative values do the opposite. 0 dB keeps them balanced.
        </Text>
        <NumberStepper
          label=""
          value={mixOptions.mixBalanceDb}
          onChange={(v) => setMixOptions((o) => ({ ...o, mixBalanceDb: v }))}
          min={-3}
          max={3}
          step={1}
          unit="dB"
          decimals={0}
        />
      </AppCard>

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">Compression</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Reduces dynamic range so quieter parts sound fuller. "Light" (2:1) is transparent; "Medium" (4:1) is denser. "Off" leaves dynamics untouched. Compression does not change tone color.
        </Text>
        <SegmentedControl<CompressionLevel>
          options={COMPRESSION_OPTIONS}
          value={mixOptions.compression}
          onChange={(v) => setMixOptions((o) => ({ ...o, compression: v }))}
        />
      </AppCard>

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">Brightness</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Boosts or cuts the vocal around 3 kHz. Positive values make vocals brighter and more forward; negative values make them warmer. Large changes will slightly alter tone color.
        </Text>
        <NumberStepper
          label=""
          value={mixOptions.brightnessDb}
          onChange={(v) => setMixOptions((o) => ({ ...o, brightnessDb: v }))}
          min={-3}
          max={3}
          step={1}
          unit="dB"
          decimals={0}
        />
      </AppCard>

      <AppCard className="mb-4">
        <Text className="text-sm font-semibold text-text dark:text-dark-text">True peak ceiling</Text>
        <Text className="text-xs text-muted dark:text-dark-muted mb-2">
          Maximum allowed peak level in the final file. -1.5 dBTP is conservative (safer against clipping when re-encoded); -1.0 dBTP is slightly louder but closer to clipping.
        </Text>
        <SegmentedControl<number>
          options={TRUE_PEAK_OPTIONS}
          value={mixOptions.truePeak}
          onChange={(v) => setMixOptions((o) => ({ ...o, truePeak: v }))}
        />
      </AppCard>

      <View className="mb-4">
        <AppButton
          label={isPreviewing ? 'Rendering preview…' : 'Preview Mix'}
          onPress={() => void handlePreview()}
          iconName="play-circle-outline"
          variant="secondary"
          fullWidth
        />
      </View>

      <SectionHeader title={`Segments (${segments.length})`} />
    </View>
  );

  const renderFooter = () => (
    <View className="pt-6">
      <AppButton
        label="Confirm & Mix"
        onPress={() => void handleConfirm()}
        iconName="checkmark-done-outline"
        fullWidth
        size="lg"
      />
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Review Narration" onBack={() => navigation.goBack()} />
      <FlatList<ReviewSegment>
        data={segments}
        keyExtractor={(i) => i.id}
        contentContainerClassName="px-4 pb-8"
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={
          <Text className="text-sm text-muted dark:text-dark-muted text-center mt-4">
            No segments marked. Use the timeline above to mark narration or breath segments.
          </Text>
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-3 mb-2">
            <View className={[
              'w-8 h-8 rounded-lg items-center justify-center mr-3',
              item.kind === 'narration' ? 'bg-danger/10' : 'bg-warning/10',
            ].join(' ')}>
              <Ionicons
                name={item.kind === 'narration' ? 'mic-off-outline' : 'volume-mute-outline'}
                size={16}
                color={item.kind === 'narration' ? '#EF4444' : '#F59E0B'}
              />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-text dark:text-dark-text">
                {fmt(item.startMs / 1000)} – {fmt(item.endMs / 1000)}
              </Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">
                {item.kind === 'narration' ? 'Narration' : 'Breath'} · {item.isAutoDetected ? 'Auto' : 'Manual'}
              </Text>
            </View>
            <Pressable
              onPress={() => handleRemoveSegment(item.id)}
              className="p-2 active:opacity-60"
            >
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </Pressable>
          </View>
        )}
      />
      <LoadingOverlay
        visible={isPreviewing || isConfirming}
        message={isPreviewing ? 'Rendering preview mix…' : 'Mixing and normalizing…'}
      />
    </SafeAreaView>
  );
}
