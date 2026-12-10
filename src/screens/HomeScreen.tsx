import React, { useCallback, useMemo } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { Task } from '@/types/task';
import { useTasks } from '@/hooks/useTasks';
import { useAppTheme } from '@/hooks/useAppTheme';
import StatTile from '@/components/StatTile';
import SectionHeader from '@/components/SectionHeader';
import TaskListItem from '@/components/TaskListItem';
import AppButton from '@/components/AppButton';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';

type HomeNavigation = NativeStackNavigationProp<RootStackParamList>;

export default function HomeScreen(): React.ReactElement {
  const navigation = useNavigation<HomeNavigation>();
  const { isDark } = useAppTheme();
  const { tasks, isLoading, isRefreshing, isError, errorMessage, refresh, refetch, activeCount, completedCount, failedCount } = useTasks();

  const recentTasks = useMemo<Task[]>(() => tasks.slice(0, 5), [tasks]);

  const handleStartNew = useCallback((): void => {
    navigation.navigate('FilePicker');
  }, [navigation]);

  const handleOpenTask = useCallback(
    (taskId: string): void => {
      navigation.navigate('TaskDetail', { taskId });
    },
    [navigation],
  );

  const renderHeader = (): React.ReactElement => (
    <View>
      <View className="flex-row items-center justify-between mb-4">
        <View>
          <Text className="text-2xl font-bold text-text dark:text-dark-text">Audio Processor</Text>
          <Text className="text-sm text-muted dark:text-dark-muted mt-1">
            Batch normalize, separate and export audio
          </Text>
        </View>
        <View className="w-11 h-11 rounded-full items-center justify-center bg-primary/10 dark:bg-primary/20">
          <Ionicons name="musical-notes" size={22} color="#2563EB" />
        </View>
      </View>

      <View className="flex-row gap-3 mb-4">
        <StatTile label="Active" value={String(activeCount)} iconName="time-outline" tone="primary" />
        <StatTile label="Completed" value={String(completedCount)} iconName="checkmark-done-outline" tone="success" />
        <StatTile label="Failed" value={String(failedCount)} iconName="alert-circle-outline" tone="danger" />
      </View>

      <AppButton
        label="Start new batch"
        onPress={handleStartNew}
        iconName="add-circle-outline"
        fullWidth
        size="lg"
      />

      <SectionHeader title="Recent tasks" />
    </View>
  );

  const renderEmpty = (): React.ReactElement => {
    if (isLoading) {
      return (
        <View className="items-center justify-center py-12">
          <Text className="text-sm text-muted dark:text-dark-muted">Loading tasks…</Text>
        </View>
      );
    }
    if (isError) {
      return <ErrorState message={errorMessage ?? 'Unable to load tasks.'} onRetry={refetch} />;
    }
    return (
      <EmptyState
        iconName="musical-notes-outline"
        title="No tasks yet"
        description="Start a new batch to normalize loudness and process your audio files."
        actionLabel="Start new batch"
        onActionPress={handleStartNew}
      />
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <FlatList<Task>
        data={recentTasks}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <TaskListItem task={item} onPress={handleOpenTask} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        contentContainerClassName="px-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => {
              void refresh();
            }}
            tintColor={isDark ? '#F1F5F9' : '#2563EB'}
            colors={['#2563EB']}
            progressBackgroundColor={isDark ? '#1E293B' : '#FFFFFF'}
          />
        }
      />
    </SafeAreaView>
  );
}