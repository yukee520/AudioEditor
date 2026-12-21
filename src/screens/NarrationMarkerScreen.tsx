import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import TrackPlayer, { useProgress, State, usePlaybackState } from 'react-native-track-player';
import Slider from '@react-native-community/slider';
import Toast from 'react-native-toast-message';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { TimeRange } from '@/types/narration';
import type { AutoSpeechRange } from '@/api/jobs';
import { muteAndMix, transcribeAudio, type TranscribeSegment } from '@/api/tasks';
import { removeServiceJob } from '@/services/uploadService';
import { getErrorMessage } from '@/utils/error';
import { useJobStore } from '@/store/useJobStore';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import SectionHeader from '@/components/SectionHeader';
import SegmentedControl from '@/components/SegmentedControl';
import LoadingOverlay from '@/components/LoadingOverlay';

type Nav = NativeStackNavigationProp<RootStackParamList, 'NarrationMarker'>;
type Route = RouteProp<RootStackParamList, 'NarrationMarker'>;

type SegmentKind = 'narration' | 'breath';
interface ReviewSegment extends TimeRange {
  kind: SegmentKind;
  isAutoDetected: boolean;
}
type PlayMode = 'vocals' | 'full';

interface TextSegment extends TranscribeSegment {
  id: string;
  muted: boolean;
}

export default function NarrationMarkerScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { jobId, vocalsUrl, audioFile } = route.params;
  const updateJob = useJobStore((s) => s.updateJob);
  const job = useJobStore((s) => s.getJob(jobId));

  const [segments, setSegments] = useState<ReviewSegment[]>([]);
  const [textSegments, setTextSegments] = useState<TextSegment[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [markStart, setMarkStart] = useState<number | null>(null);
  const [markKind, setMarkKind] = useState<SegmentKind>('narration');
  const [seekingValue, setSeekingValue] = useState<number | null>(null);
  const [playMode, setPlayMode] = useState<PlayMode>('vocals');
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
      const url = vocalsUrl;
      if (!url) return;
      try {
        await TrackPlayer.reset();
        await TrackPlayer.add({ id: `${jobId}_${playMode}`, url, title: audioFile.name, artist: 'Vocals' });
      } catch (e) { console.log('player error', e); }
    };
    void load();
  }, [jobId, vocalsUrl, playMode, audioFile.name]);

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

  const handlePlayPause = useCallback(async () => {
    if (playerState.state === State.Playing) await TrackPlayer.pause();
    else await TrackPlayer.play();
  }, [playerState.state]);

  const handleSeek = useCallback(async (val: number) => {
    await TrackPlayer.seekTo(val);
  }, []);

  const handleMarkCurrent = useCallback(() => {
    const currentMs = Math.round((seekingValue ?? progress.position) * 1000);
    if (markStart === null) {
      setMarkStart(currentMs);
      Toast.show({ type: 'info', text1: `Start marked (${markKind})`, visibilityTime: 1500 });
    } else {
      const startMs = markStart;
      const endMs = currentMs;
      if (endMs <= startMs) {
        Toast.show({ type: 'error', text1: 'End must be after start' });
        setMarkStart(null);
        return;
      }
      const seg: ReviewSegment = {
        id: `manual_${Date.now()}`, startMs, endMs, kind: markKind, isAutoDetected: false,
      };
      setSegments((prev) => [...prev, seg].sort((a, b) => a.startMs - b.startMs));
      setMarkStart(null);
      Toast.show({ type: 'success', text1: `Added ${markKind} segment` });
    }
  }, [markKind, markStart, progress.position, seekingValue]);

  const handleRemove = useCallback((id: string) => {
    setSegments((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const handleTranscribe = useCallback(async () => {
    if (!job) return;
    const mixId = job.mergedId ?? job.jobId;
    setIsTranscribing(true);
    try {
      const result = await transcribeAudio(mixId);
      const mapped: TextSegment[] = result.segments.map((seg, i) => ({
        ...seg,
        id: `text_${i}`,
        muted: false,
      }));
      setTextSegments(mapped);
      if (mapped.length === 0) {
        Toast.show({ type: 'info', text1: 'No text detected' });
      } else {
        Toast.show({
          type: 'success',
          text1: `Transcribed ${mapped.length} segments`,
          text2: `Language: ${result.language}`,
        });
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Transcription failed', text2: getErrorMessage(e) });
    } finally {
      setIsTranscribing(false);
    }
  }, [job]);

  const handleToggleTextSegment = useCallback((id: string) => {
    setTextSegments((prev) =>
      prev.map((seg) => {
        if (seg.id !== id) return seg;
        const nextMuted = !seg.muted;
        if (nextMuted) {
          setSegments((current) => {
            const exists = current.some((s) => s.id === id);
            if (exists) return current;
            const newSeg: ReviewSegment = {
              id,
              startMs: seg.startMs,
              endMs: seg.endMs,
              kind: 'narration',
              isAutoDetected: false,
            };
            return [...current, newSeg].sort((a, b) => a.startMs - b.startMs);
          });
        } else {
          setSegments((current) => current.filter((s) => s.id !== id));
        }
        return { ...seg, muted: nextMuted };
      }),
    );
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!job || !job.accompanimentUrl || !vocalsUrl) {
      Alert.alert('Missing stems', 'Cannot process without vocal and accompaniment tracks.');
      return;
    }
    const mixId = job.mergedId ?? job.jobId;
    setIsProcessing(true);
    try {
      const narrationRanges = segments.filter((s) => s.kind === 'narration').map(({ id, startMs, endMs }) => ({ id, startMs, endMs }));
      const breathRanges = segments.filter((s) => s.kind === 'breath').map(({ id, startMs, endMs }) => ({ id, startMs, endMs }));

      const allRanges = [...narrationRanges, ...breathRanges];
      const result = await muteAndMix(mixId, allRanges, true);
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
      Toast.show({ type: 'success', text1: 'Complete', text2: 'Final audio saved.' });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Failed', text2: getErrorMessage(e) });
    } finally {
      setIsProcessing(false);
    }
  }, [job, jobId, navigation, segments, updateJob, vocalsUrl]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

  const renderHeader = () => (
    <View>
      <AppCard className="mb-4 mt-2">
        <Text className="text-center font-bold text-text dark:text-dark-text mb-3" numberOfLines={1}>
          {audioFile.name}
        </Text>

        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-muted dark:text-dark-muted w-10">
            {fmt(seekingValue ?? progress.position)}
          </Text>
          <View className="flex-1 mx-2">
            <Slider
              style={{ width: '100%', height: 40 }}
              minimumValue={0}
              maximumValue={progress.duration || 1}
              value={seekingValue ?? progress.position}
              onSlidingStart={() => setSeekingValue(progress.position)}
              onValueChange={(val) => setSeekingValue(val)}
              onSlidingComplete={(val) => { setSeekingValue(null); void handleSeek(val); }}
              minimumTrackTintColor="#2563EB"
              maximumTrackTintColor="#E2E8F0"
              thumbTintColor="#2563EB"
            />
          </View>
          <Text className="text-xs text-muted dark:text-dark-muted w-10 text-right">
            {fmt(progress.duration)}
          </Text>
        </View>

        <View className="flex-row items-center justify-around mt-2">
          <View className="w-12" />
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
            onPress={handleMarkCurrent}
            className={[
              'w-12 h-12 rounded-full items-center justify-center',
              markStart !== null ? 'bg-danger/20 dark:bg-danger/30' : 'bg-muted/10 dark:bg-dark-border',
            ].join(' ')}
          >
            <Ionicons
              name={markStart !== null ? 'stop-circle-outline' : 'flag-outline'}
              size={24}
              color={markStart !== null ? '#EF4444' : '#64748B'}
            />
          </Pressable>
        </View>

        <View className="mt-3">
          <Text className="text-xs text-muted dark:text-dark-muted mb-1">Mark kind</Text>
          <SegmentedControl<SegmentKind>
            options={[
              { label: 'Narration', value: 'narration' },
              { label: 'Breath', value: 'breath' },
            ]}
            value={markKind}
            onChange={setMarkKind}
          />
        </View>

        {markStart !== null && (
          <View className="mt-2">
            <Text className="text-xs text-danger dark:text-danger text-center">
              Start marked at {fmt(markStart / 1000)} ({markKind}). Tap flag again to set end.
            </Text>
          </View>
        )}

        <View className="mt-3">
          <AppButton
            label={isTranscribing ? 'Transcribing…' : 'Transcribe to text'}
            onPress={() => void handleTranscribe()}
            iconName="text-outline"
            variant="secondary"
            fullWidth
          />
        </View>
      </AppCard>

      <SectionHeader title={`Segments (${segments.length})`} />
    </View>
  );

  const renderFooter = () => (
    <View className="pt-6">
      {textSegments.length > 0 && (
        <View className="mb-6">
          <Text className="text-sm font-semibold uppercase tracking-wide text-muted dark:text-dark-muted px-1 mb-2">
            Transcribed text (tap to mute/unmute)
          </Text>
          {textSegments.map((seg) => (
            <Pressable
              key={seg.id}
              onPress={() => handleToggleTextSegment(seg.id)}
              className={[
                'flex-row items-center border rounded-xl p-3 mb-2 active:opacity-80',
                seg.muted
                  ? 'bg-danger/10 dark:bg-danger/20 border-danger dark:border-danger'
                  : 'bg-card dark:bg-dark-card border-border dark:border-dark-border',
              ].join(' ')}
            >
              <Ionicons
                name={seg.muted ? 'checkbox' : 'square-outline'}
                size={20}
                color={seg.muted ? '#EF4444' : '#64748B'}
                style={{ marginRight: 8 }}
              />
              <View className="flex-1">
                <Text className="text-xs text-muted dark:text-dark-muted mb-0.5">
                  {fmt(seg.startMs / 1000)} – {fmt(seg.endMs / 1000)}
                </Text>
                <Text
                  className={[
                    'text-sm',
                    seg.muted ? 'text-danger dark:text-danger line-through' : 'text-text dark:text-dark-text',
                  ].join(' ')}
                >
                  {seg.text || '(empty)'}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}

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
            No segments marked. Tap the flag to add narration or breath segments, or tap Transcribe to text.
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
              onPress={() => handleRemove(item.id)}
              className="p-2 active:opacity-60"
            >
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </Pressable>
          </View>
        )}
      />
      <LoadingOverlay visible={isProcessing || isTranscribing} message={isTranscribing ? 'Transcribing audio to text…' : 'Mixing and normalizing…'} />
    </SafeAreaView>
  );
      }
