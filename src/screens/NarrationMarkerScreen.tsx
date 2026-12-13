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
import { formatDuration } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import SectionHeader from '@/components/SectionHeader';
import LoadingOverlay from '@/components/LoadingOverlay';

type Nav = NativeStackNavigationProp<RootStackParamList, 'NarrationMarker'>;
type Route = RouteProp<RootStackParamList, 'NarrationMarker'>;

// 将后端返回的简单格式转为前端需要的带 ID 的格式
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
  const [isSaving, setIsSaving] = useState<boolean>(false);

  const progress = useProgress();
  const playerState = usePlaybackState();

  // 1. 初始化播放器 & 加载自动标记
  useEffect(() => {
    const initData = async () => {
      // 初始化播放器
      try {
        await TrackPlayer.setupPlayer();
        await TrackPlayer.add({
          id: jobId,
          url: vocalsUrl || '',
          title: audioFile.name,
          artist: 'Vocals (Processed)',
        });
      } catch (e) {
        console.log('Player setup error', e);
      }

      // 加载自动标记
      if (job?.autoSpeechRanges) {
        const loaded = job.autoSpeechRanges.map((r: AutoSpeechRange, index: number) => ({
          id: `auto_${index}`,
          startMs: r.startMs,
          endMs: r.endMs,
          isAutoDetected: true,
        }));
        setSegments(loaded);
      }
    };
    void initData();

    return () => {
      TrackPlayer.reset();
    };
  }, [jobId, vocalsUrl, audioFile.name, job]);

  // 2. 播放/暂停控制
  const handlePlayPause = useCallback(async () => {
    if (playerState.state === State.Playing) {
      await TrackPlayer.pause();
    } else {
      await TrackPlayer.play();
    }
  }, [playerState.state]);

  // 3. 进度条拖动跳转
  const handleSeek = useCallback(async (value: number) => {
    await TrackPlayer.seekTo(value);
  }, []);

  // 4. 移除不需要静音的段（比如误判的）
  const handleRemoveSegment = useCallback((id: string) => {
    setSegments((prev) => prev.filter((s) => s.id !== id));
  }, []);

  // 5. 提交执行
  const handleSave = useCallback(async () => {
    setIsSaving(true);
    try {
      // 只传递最终确认要静音的段
      const finalRanges = segments.map((s) => ({
        id: s.id,
        startMs: s.startMs,
        endMs: s.endMs,
      }));
      const result = await muteAndMix(jobId, finalRanges, true);
      updateJob(jobId, { status: 'completed', outputUrl: result.outputUrl, ranges: finalRanges });
      Toast.show({
        type: 'success',
        text1: 'Processing complete',
        text2: 'Final m4a is ready.',
      });
      Alert.alert('Success', 'Output saved successfully.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (error) {
      Toast.show({
        type: 'error',
        text1: 'Processing failed',
        text2: getErrorMessage(error),
      });
    } finally {
      setIsSaving(false);
    }
  }, [jobId, navigation, segments, updateJob]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const renderHeader = (): React.ReactElement => (
    <View>
      {/* 播放器 UI */}
      <AppCard className="mb-4">
        <Text className="text-center font-bold text-text dark:text-dark-text mb-4" numberOfLines={1}>
          {audioFile.name}
        </Text>
        
        {/* 进度条 (使用原生 View 模拟，如果需要滑动，建议换用 @react-native-community/slider) */}
        <View className="flex-row items-center justify-between">
          <Text className="text-xs text-muted dark:text-dark-muted">{formatTime(progress.position)}</Text>
          <View className="flex-1 mx-3 h-1.5 bg-border dark:bg-dark-border rounded-full overflow-hidden">
            <View
              className="h-full bg-primary dark:bg-primary"
              style={{ width: `${(progress.position / (progress.duration || 1)) * 100}%` }}
            />
          </View>
          <Text className="text-xs text-muted dark:text-dark-muted">{formatTime(progress.duration)}</Text>
        </View>

        {/* 播放按钮 */}
        <View className="items-center mt-4">
          <Pressable
            onPress={() => void handlePlayPause()}
            className="w-16 h-16 bg-primary/10 dark:bg-primary/20 rounded-full items-center justify-center active:opacity-60"
          >
            <Ionicons
              name={playerState.state === State.Playing ? 'pause' : 'play'}
              size={32}
              color="#2563EB"
              style={{ marginLeft: playerState.state === State.Playing ? 0 : 4 }}
            />
          </Pressable>
        </View>
      </AppCard>

      <View className="bg-warning/10 dark:bg-warning/20 p-3 rounded-xl mb-4">
        <Text className="text-xs text-text dark:text-dark-text text-center">
          Auto-detected narration segments are listed below. If a segment is actually singing, swipe to remove it. Confirming will mute all listed segments and add reverb to the vocals.
        </Text>
      </View>

      <SectionHeader title={`Segments to mute (${segments.length})`} />
    </View>
  );

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Review & Confirm" onBack={() => navigation.goBack()} />
      
      <FlatList<ReviewSegment>
        data={segments}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        renderItem={({ item }) => (
          <View className="flex-row items-center bg-card dark:bg-dark-card border border-border dark:border-dark-border rounded-xl p-3 mb-2">
            <View className="w-8 h-8 rounded-lg bg-danger/10 items-center justify-center mr-3">
              <Ionicons name="mic-off-outline" size={16} color="#EF4444" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-semibold text-text dark:text-dark-text">
                {formatTime(item.startMs / 1000)} – {formatTime(item.endMs / 1000)}
              </Text>
              <Text className="text-xs text-muted dark:text-dark-muted mt-0.5">
                {item.isAutoDetected ? 'Auto-detected narration' : 'Manual segment'}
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
        ListEmptyComponent={
          <Text className="text-sm text-muted text-center mt-8">
            No segments to mute. The final output will keep all vocals.
          </Text>
        }
        ListFooterComponent={() => (
          <View className="pt-6">
            <AppButton
              label="Confirm & Generate Final Audio"
              onPress={() => void handleSave()}
              iconName="checkmark-done-outline"
              fullWidth
              size="lg"
            />
          </View>
        )}
        contentContainerClassName="px-4 pb-8"
      />
      
      <LoadingOverlay visible={isSaving} message="Applying reverb, mixing and normalizing…" />
    </SafeAreaView>
  );
      }
