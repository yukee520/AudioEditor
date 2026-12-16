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
import { muteAndMix } from '@/api/tasks';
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

interface ReviewSegment extends TimeRange {
  isAutoDetected: boolean;
}

type PlayMode = 'vocals' | 'full';

export default function NarrationMarkerScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { jobId, vocalsUrl, audioFile } = route.params;
  const updateJob = useJobStore((s) => s.updateJob);
  const job = useJobStore((s) => s.getJob(jobId));

  const [segments, setSegments] = useState<ReviewSegment[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [markStart, setMarkStart] = useState<number | null>(null);
  const [seekingValue, setSeekingValue] = useState<number | null>(null);
  const [playMode, setPlayMode] = useState<PlayMode>('vocals');
  const hasLoadedSegments = useRef(false);

  const progress = useProgress();
  const playerState = usePlaybackState();

  // 初始化：只 setup 一次，不主动 add（避免重复）
  useEffect(() => {
    const setup = async () => {
      try {
        await TrackPlayer.setupPlayer();
      } catch {
        // already set up
      }
    };
    void setup();
    return () => {
      void TrackPlayer.pause();
    };
  }, []);

  // 播放模式或 URL 变化时重新加载音轨
  useEffect(() => {
    const loadTrack = async () => {
      const url = playMode === 'full' ? job?.fullMixUrl ?? vocalsUrl : vocalsUrl;
      if (!url) {
        Alert.alert('No audio', 'Audio URL is missing. Try re-uploading the file.');
        return;
      }
      try {
        await TrackPlayer.reset();
        await TrackPlayer.add({
          id: `${jobId}_${playMode}`,
          url,
          title: audioFile.name,
          artist: playMode === 'full' ? 'Full mix' : 'Vocals only',
        });
      } catch (e) {
        console.log('TrackPlayer load error:', e);
      }
    };
    void loadTrack();
  }, [jobId, vocalsUrl, playMode, audioFile.name, job?.fullMixUrl]);

  // 加载自动标记（只一次）
  useEffect(() => {
    if (!hasLoadedSegments.current && job?.autoSpeechRanges) {
      setSegments(
        job.autoSpeechRanges.map((r: AutoSpeechRange, i) => ({
          id: `auto_${i}`,
          startMs: r.startMs,
          endMs: r.endMs,
          isAutoDetected: true,
        })),
      );
      hasLoadedSegments.current = true;
    }
  }, [job]);

  const handlePlayPause = useCallback(async () => {
    if (playerState.state === State.Playing) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  }, [playerState.state]);

  const handleSeek = useCallback(async (value: number) => {
    await TrackPlayer.seekTo(value);
  }, []);

  const handleMarkCurrent = useCallback(() => {
    const currentMs = Math.round((seekingValue ?? progress.position) * 1000);
    if (markStart === null) {
      setMarkStart(currentMs);
      Toast.show({
        type: 'info',
        text1: 'Start marked',
        text2: `From ${Math.floor(currentMs / 1000)}s. Tap flag again to set end.`,
        visibilityTime: 2000,
      });
    } else {
      const startMs = markStart;
      const endMs = currentMs;
      if (endMs <= startMs) {
        Toast.show({ type: 'error', text1: 'Invalid range', text2: 'End must be after start.' });
        setMarkStart(null);
        return;
      }
      const newSegment: ReviewSegment = {
        id: `manual_${Date.now()}`,
        startMs,
        endMs,
        isAutoDetected: false,
      };
      setSegments((prev) => [...prev, newSegment].sort((a, b) => a.startMs - b.startMs));
      setMarkStart(null);
      Toast.show({ type: 'success', text1: 'Segment added' });
    }
  }, [markStart, progress.position, seekingValue]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      await TrackPlayer.pause();
      const finalRanges = segments.map((s) => ({ id: s.id, startMs: s.startMs, endMs: s.endMs }));
      const result = await muteAndMix(jobId, finalRanges, true);
      updateJob(jobId, { status: 'completed', outputUrl: result.outputUrl, ranges: finalRanges });
      Toast.show({ type: 'success', text1: 'Complete', text2: 'Final audio is ready.' });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Failed', text2: getErrorMessage(e) });
    } finally {
      setIsSaving(false);
    }
  }, [jobId, navigation, segments, updateJob]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

  const renderHeader = () => (
    <View>
      <AppCard className="mb-4 mt-2">
        <Text className="text-center font-bold text-text dark:text-dark-text mb-3" numberOfLines={1}>
          {audioFile.name}
        </Text>

        <View className="mb-3">
          <SegmentedControl<PlayMode>
            options={[
              { label: 'Vocals only', value: 'vocals' },
              { label: 'Full mix', value: 'full' },
            ]}
            value={playMode}
            onChange={setPlayMode}
          />
        </View>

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
              onSlidingComplete={(val) => {
                setSeekingValue(null);
                void handleSeek(val);
              }}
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
              size={32}
              color="#2563EB"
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

        {markStart !== null && (
          <View className="mt-2">
            <Text className="text-xs text-danger dark:text-danger text-center">
              Start marked at {fmt(markStart / 1000)}. Tap flag again to set end.
            </Text>
          </View>
        )}
      </AppCard>

      <SectionHeader title={`Segments to Mute (${segments.length})`} />
    </View>
  );

  const renderFooter = () => (
    <View className="pt-6">
      <AppButton
        label="Confirm & Mix"
        onPress={() => void handleSave()}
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
            No segments to mute. The final output will keep all vocals.
          </Text>
        }
        renderItem={({ item }) => (
          <View className="flex-row items-center bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-3 mb-2">
            <View className="w-8 h-8 rounded-lg bg-danger/10 items-center justify-center mr-3">
              <Ionicons name="mic-off-outline" size={16} color="#EF4444" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-text dark:text-dark-text">
                {fmt(item.startMs / 1000)} – {fmt(item.endMs / 1000)}
              </Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">
                {item.isAutoDetected ? 'Auto-detected narration' : 'Manual segment'}
              </Text>
            </View>
            <Pressable
              onPress={() => setSegments((prev) => prev.filter((s) => s.id !== item.id))}
              className="p-2 active:opacity-60"
            >
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </Pressable>
          </View>
        )}
      />
      <LoadingOverlay visible={isSaving} message="Mixing and normalizing…" />
    </SafeAreaView>
  );
}
