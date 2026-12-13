import React, { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import TrackPlayer, { useProgress, State, usePlaybackState } from 'react-native-track-player';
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
import LoadingOverlay from '@/components/LoadingOverlay';

type Nav = NativeStackNavigationProp<RootStackParamList, 'NarrationMarker'>;
type Route = RouteProp<RootStackParamList, 'NarrationMarker'>;

interface ReviewSegment extends TimeRange {
  isAutoDetected: boolean;
}

export default function NarrationMarkerScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { jobId, vocalsUrl, audioFile } = route.params;
  const updateJob = useJobStore((state) => state.updateJob);
  const job = useJobStore((state) => state.getJob(jobId));

  const [segments, setSegments] = useState<ReviewSegment[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  const progress = useProgress();
  const playerState = usePlaybackState();

  useEffect(() => {
    const init = async () => {
      try {
        await TrackPlayer.setupPlayer();
        await TrackPlayer.add({ id: jobId, url: vocalsUrl || '', title: audioFile.name, artist: 'Vocals' });
      } catch (e) { console.log(e); }
      if (job?.autoSpeechRanges) {
        setSegments(job.autoSpeechRanges.map((r: AutoSpeechRange, i: number) => ({ id: `auto_${i}`, startMs: r.startMs, endMs: r.endMs, isAutoDetected: true })));
      }
    };
    void init();
    return () => { TrackPlayer.reset(); };
  }, [jobId, vocalsUrl, audioFile.name, job]);

  const handlePlayPause = useCallback(async () => {
    if (playerState.state === State.Playing) await TrackPlayer.pause();
    else await TrackPlayer.play();
  }, [playerState.state]);

  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      const finalRanges = segments.map((s) => ({ id: s.id, startMs: s.startMs, endMs: s.endMs }));
      const result = await muteAndMix(jobId, finalRanges, true);
      updateJob(jobId, { status: 'completed', outputUrl: result.outputUrl, ranges: finalRanges });
      Toast.show({ type: 'success', text1: 'Complete', text2: 'Final audio is ready.' });
      navigation.goBack();
    } catch (e) {
      Toast.show({ type: 'error', text1: 'Failed', text2: getErrorMessage(e) });
    } finally { setIsSaving(false); }
  }, [jobId, navigation, segments, updateJob]);

  const fmt = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Review Narration" onBack={() => navigation.goBack()} />
      <FlatList<ReviewSegment>
        data={segments}
        keyExtractor={(i) => i.id}
        contentContainerClassName="px-4 pb-8"
        ListHeaderComponent={() => (
          <View>
            <AppCard className="mb-4 mt-2">
              <Text className="text-center font-bold text-text dark:text-dark-text mb-4" numberOfLines={1}>{audioFile.name}</Text>
              <View className="flex-row items-center justify-between">
                <Text className="text-xs text-muted dark:text-dark-muted">{fmt(progress.position)}</Text>
                <View className="flex-1 mx-3 h-1.5 bg-border dark:bg-dark-border rounded-full overflow-hidden">
                  <View className="h-full bg-primary dark:bg-primary" style={{ width: `${(progress.position / (progress.duration || 1)) * 100}%` }} />
                </View>
                <Text className="text-xs text-muted dark:text-dark-muted">{fmt(progress.duration)}</Text>
              </View>
              <View className="items-center mt-4">
                <Pressable onPress={() => void handlePlayPause()} className="w-16 h-16 bg-primary/10 dark:bg-primary/20 rounded-full items-center justify-center">
                  <Ionicons name={playerState.state === State.Playing ? 'pause' : 'play'} size={32} color="#2563EB" style={{ marginLeft: playerState.state === State.Playing ? 0 : 4 }} />
                </Pressable>
              </View>
            </AppCard>
            <SectionHeader title={`Segments to Mute (${segments.length})`} />
          </View>
        )}
        renderItem={({ item }) => (
          <View className="flex-row items-center bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-3 mb-2">
            <View className="w-8 h-8 rounded-lg bg-danger/10 items-center justify-center mr-3">
              <Ionicons name="mic-off-outline" size={16} color="#EF4444" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-text dark:text-dark-text">{fmt(item.startMs / 1000)} – {fmt(item.endMs / 1000)}</Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">{item.isAutoDetected ? 'Auto-detected' : 'Manual'}</Text>
            </View>
            <Pressable onPress={() => setSegments((prev) => prev.filter((s) => s.id !== item.id))} className="p-2">
              <Ionicons name="trash-outline" size={20} color="#EF4444" />
            </Pressable>
          </View>
        )}
        ListFooterComponent={() => (
          <View className="pt-6">
            <AppButton label="Confirm & Mix" onPress={() => void handleSave()} iconName="checkmark-done-outline" fullWidth size="lg" />
          </View>
        )}
      />
      <LoadingOverlay visible={isSaving} message="Mixing and normalizing…" />
    </SafeAreaView>
  );
}
