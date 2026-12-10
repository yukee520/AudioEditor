import React, { useCallback } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '@/types/navigation';
import type { Task } from '@/types/task';
import { useTasks } from '@/hooks/useTasks';
import { useAppTheme } from '@/hooks/useAppTheme';
import ScreenHeader from '@/components/ScreenHeader';
import TaskListItem from '@/components/TaskListItem';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';

type TaskQueueNavigation = NativeStackNavigationProp<RootStackParamList>;

export default function TaskQueueScreen(): React.ReactElement {
  const navigation = useNavigation<TaskQueueNavigation>();
  const { isDark } = useAppTheme();
  const { tasks, isLoading, isRefreshing, isError, errorMessage, refresh, refetch, activeCount } = useTasks();

  const handleOpenTask = useCallback(
    (taskId: string): void => {
      navigation.navigate('TaskDetail', { taskId });
    },
    [navigation],
  );

  const handleStartNew = useCallback((): void => {
    navigation.navigate('FilePicker');
  }, [navigation]);

  const renderEmpty = (): React.ReactElement => {
    if (isLoading) {
      return (
        <View className="items-center justify-center py-16">
          <Text className="text-sm text-muted dark:text-dark-muted">Loading tasks…</Text>
        </View>
      );
    }
    if (isError) {
      return <ErrorState message={errorMessage ?? 'Unable to load tasks.'} onRetry={refetch} />;
    }
    return (
      <EmptyState
        iconName="list-outline"
        title="Your queue is empty"
        description="Queue a batch to see processing tasks here."
        actionLabel="Start new batch"
        onActionPress={handleStartNew}
      />
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Task queue"
        subtitle={activeCount > 0 ? `${activeCount} active task${activeCount === 1 ? '' : 's'}` : 'All tasks'}
      />
      <FlatList<Task>
        data={tasks}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <TaskListItem task={item} onPress={handleOpenTask} />}
        ListEmptyComponent={renderEmpty}
        contentContainerClassName="px-4 pt-4 pb-8"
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