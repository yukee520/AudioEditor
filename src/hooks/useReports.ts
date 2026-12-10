import { useCallback } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { listReports } from '@/api/reports';
import type { BatchReport } from '@/types/report';

export const REPORTS_QUERY_KEY: readonly string[] = ['reports'];

export interface UseReportsResult {
  reports: BatchReport[];
  isLoading: boolean;
  isRefreshing: boolean;
  isError: boolean;
  errorMessage: string | null;
  refetch: () => void;
  refresh: () => Promise<void>;
}

export function useReports(): UseReportsResult {
  const query: UseQueryResult<BatchReport[], Error> = useQuery<BatchReport[], Error>({
    queryKey: REPORTS_QUERY_KEY,
    queryFn: listReports,
    staleTime: 10000,
    retry: 1,
  });

  const refresh = useCallback(async (): Promise<void> => {
    await query.refetch();
  }, [query]);

  return {
    reports: query.data ?? [],
    isLoading: query.isLoading,
    isRefreshing: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage: query.error ? query.error.message : null,
    refetch: () => {
      void query.refetch();
    },
    refresh,
  };
}