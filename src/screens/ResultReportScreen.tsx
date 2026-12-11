import React, { useCallback, useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, RefreshControl, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from 'react-native-vector-icons/Ionicons';
import type { BatchReport, ReportEntry } from '@/types/report';
import { getLufsDeltaLabel, getReportSuccessRate } from '@/types/report';
import { PROCESS_MODE_LABELS } from '@/types/process';
import { useReports } from '@/hooks/useReports';
import { useAppTheme } from '@/hooks/useAppTheme';
import { formatDb, formatDuration, formatTimestamp } from '@/utils/format';
import ScreenHeader from '@/components/ScreenHeader';
import AppCard from '@/components/AppCard';
import AppButton from '@/components/AppButton';
import EmptyState from '@/components/EmptyState';
import ErrorState from '@/components/ErrorState';
import ReportListItem from '@/components/ReportListItem';
import SectionHeader from '@/components/SectionHeader';

interface SelectedReportState {
  report: BatchReport | null;
  entry: ReportEntry | null;
}

export default function ResultReportScreen(): React.ReactElement {
  const { isDark } = useAppTheme();
  const { reports, isLoading, isRefreshing, isError, errorMessage, refresh, refetch } = useReports();
  const [selected, setSelected] = useState<SelectedReportState>({ report: null, entry: null });

  const latestReport = useMemo<BatchReport | null>(() => reports[0] ?? null, [reports]);

  const handleOpenEntry = useCallback(
    (entry: ReportEntry): void => {
      const parent = reports.find((report) => report.entries.some((item) => item.id === entry.id)) ?? null;
      setSelected({ report: parent, entry });
    },
    [reports],
  );

  const handleCloseModal = useCallback((): void => {
    setSelected({ report: null, entry: null });
  }, []);

  const renderEmpty = (): React.ReactElement => {
    if (isLoading) {
      return (
        <View className="items-center justify-center py-16">
          <Text className="text-sm text-muted dark:text-dark-muted">Loading reports…</Text>
        </View>
      );
    }
    if (isError) {
      return <ErrorState message={errorMessage ?? 'Unable to load reports.'} onRetry={refetch} />;
    }
    return (
      <EmptyState
        iconName="document-text-outline"
        title="No reports yet"
        description="Reports appear here after a batch finishes processing."
      />
    );
  };

  const renderHeader = (): React.ReactElement | null => {
    if (!latestReport) {
      return null;
    }
    const successRate = getReportSuccessRate(latestReport);
    return (
      <View>
        <SectionHeader title="Latest batch" />
        <AppCard className="mb-4">
          <View className="flex-row items-center justify-between mb-2">
            <Text className="text-sm font-semibold text-text dark:text-dark-text">
              {PROCESS_MODE_LABELS[latestReport.mode]}
            </Text>
            <Text className="text-xs text-muted dark:text-dark-muted">
              {formatTimestamp(latestReport.createdAt)}
            </Text>
          </View>
          <View className="flex-row items-center justify-between">
            <View className="items-center flex-1">
              <Text className="text-lg font-bold text-success dark:text-success">{latestReport.completedFiles}</Text>
              <Text className="text-xs text-muted dark:text-dark-muted">Completed</Text>
            </View>
            <View className="items-center flex-1">
              <Text className="text-lg font-bold text-danger dark:text-danger">{latestReport.failedFiles}</Text>
              <Text className="text-xs text-muted dark:text-dark-muted">Failed</Text>
            </View>
            <View className="items-center flex-1">
              <Text className="text-lg font-bold text-primary dark:text-primary">{successRate}%</Text>
              <Text className="text-xs text-muted dark:text-dark-muted">Success</Text>
            </View>
          </View>
        </AppCard>
        <SectionHeader title="Entries" />
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
      <ScreenHeader title="Reports" subtitle={`${reports.length} batch${reports.length === 1 ? '' : 'es'}`} />
      <FlatList<ReportEntry>
        data={latestReport ? latestReport.entries : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <ReportListItem entry={item} onPress={handleOpenEntry} />}
        ListHeaderComponent={renderHeader}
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

      <Modal
        visible={selected.entry !== null}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={handleCloseModal}
      >
        <SafeAreaView className="flex-1 bg-background dark:bg-dark-bg" edges={['top', 'left', 'right']}>
          <ScreenHeader title="Report entry" onBack={handleCloseModal} />
          {selected.entry ? (
            <View className="px-4 pt-4">
              <AppCard>
                <DetailRow label="File" value={selected.entry.fileName} />
                <DetailRow label="Mode" value={PROCESS_MODE_LABELS[selected.entry.mode]} />
                <DetailRow label="Loudness" value={getLufsDeltaLabel(selected.entry)} />
                <DetailRow label="True peak" value={formatDb(selected.entry.outputTruePeakDb)} />
                <DetailRow label="Duration" value={formatDuration(selected.entry.durationMs)} />
                <DetailRow label="Processing time" value={formatDuration(selected.entry.processingTimeMs)} />
                <DetailRow label="Output file" value={selected.entry.outputName ?? '—'} />
                <DetailRow label="Status" value={selected.entry.status} />
                {selected.entry.warning ? (
                  <View className="mt-2 flex-row items-start bg-danger/10 dark:bg-danger/20 rounded-lg px-2 py-1.5">
                    <Ionicons name="warning-outline" size={14} color="#EF4444" />
                    <Text className="text-xs text-danger dark:text-danger ml-1 flex-1">
                      {selected.entry.warning}
                    </Text>
                  </View>
                ) : null}
              </AppCard>
              <View className="mt-4">
                <AppButton label="Close" onPress={handleCloseModal} variant="secondary" fullWidth />
              </View>
            </View>
          ) : null}
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

interface DetailRowProps {
  label: string;
  value: string;
}

function DetailRow({ label, value }: DetailRowProps): React.ReactElement {
  return (
    <View className="flex-row items-center justify-between py-1.5">
      <Text className="text-xs text-muted dark:text-dark-muted">{label}</Text>
      <Text className="text-sm font-medium text-text dark:text-dark-text ml-3 flex-1 text-right" numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}