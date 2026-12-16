import React, { useCallback, useMemo } from 'react';
import { FlatList, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Linking } from 'react-native';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { RootStackParamList } from '@/types/navigation';
import type { LocalJob } from '@/store/useJobStore';
import { useJobStore } from '@/store/useJobStore';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatRelativeTime } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import EmptyState from '@/components/EmptyState';
import AppButton from '@/components/AppButton';

type Nav = NativeStackNavigationProp<RootStackParamList>;

export default function ResultReportScreen(): React.ReactElement {
  const navigation = useNavigation<Nav>();
  const { isDark } = useAppTheme();
  const jobs = useJobStore((s) => s.jobs);
  const [isRefreshing, setIsRefreshing] = React.useState(false);

  const completed = useMemo<LocalJob[]>(
    () => jobs.filter((j) => j.status === 'completed' && j.outputUrl),
    [jobs],
  );

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    setTimeout(() => setIsRefreshing(false), 400);
  }, []);

  const handleOpen = useCallback((job: LocalJob) => {
    if (!job.outputUrl) return;
    Linking.openURL(job.outputUrl).catch(() => {});
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader
        title="Reports"
        subtitle={`${completed.length} completed`}
        rightIconName="add"
        onRightPress={() => navigation.navigate('FilePicker')}
      />
      <FlatList<LocalJob>
        data={completed}
        keyExtractor={(item) => item.jobId}
        contentContainerClassName="px-4 pt-4 pb-8"
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={isDark ? '#F1F5F9' : '#2563EB'}
            colors={['#2563EB']}
            progressBackgroundColor={isDark ? '#1E293B' : '#FFFFFF'}
          />
        }
        ListEmptyComponent={
          <EmptyState
            iconName="document-text-outline"
            title="No completed reports"
            description="Completed tasks will appear here. Upload an audio file to get started."
            actionLabel="Upload audio"
            onActionPress={() => navigation.navigate('FilePicker')}
          />
        }
        renderItem={({ item }) => (
          <AppCard className="mb-3">
            <View className="flex-row items-start justify-between mb-2">
              <View className="flex-1 mr-2">
                <Text numberOfLines={1} className="text-base font-semibold text-text dark:text-dark-text">
                  {item.fileName}
                </Text>
                <Text className="text-xs text-muted dark:text-dark-muted mt-1">
                  Completed · {formatRelativeTime(item.updatedAt)}
                </Text>
              </View>
              <View className="flex-row items-center">
                <Ionicons name="checkmark-circle" size={20} color="#10B981" />
              </View>
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-xs text-muted dark:text-dark-muted">
                {item.ranges.length} segment{item.ranges.length === 1 ? '' : 's'} muted
              </Text>
              <AppButton
                label="Download"
                onPress={() => handleOpen(item)}
                iconName="download-outline"
                size="sm"
                variant="secondary"
              />
            </View>
          </AppCard>
        )}
      />
    </SafeAreaView>
  );
      }
