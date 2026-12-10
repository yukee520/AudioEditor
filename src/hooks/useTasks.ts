import { useCallback, useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { listTasks } from '@/api/tasks';
import type { Task } from '@/types/task';

export const TASKS_QUERY_KEY: readonly string[] = ['tasks'];

export interface UseTasksResult {
  tasks: Task[];
  isLoading: boolean;
  isRefreshing: boolean;
  isError: boolean;
  errorMessage: string | null;
  refetch: () => void;
  refresh: () => Promise<void>;
  activeCount: number;
  completedCount: number;
  failedCount: number;
}

export function useTasks(): UseTasksResult {
  const query: UseQueryResult<Task[], Error> = useQuery<Task[], Error>({
    queryKey: TASKS_QUERY_KEY,
    queryFn: listTasks,
    staleTime: 5000,
    refetchInterval: 10000,
    retry: 1,
  });

  const refresh = useCallback(async (): Promise<void> => {
    await query.refetch();
  }, [query]);

  const stats = useMemo(() => {
    const tasks = query.data ?? [];
    let active = 0;
    let completed = 0;
    let failed = 0;
    for (const task of tasks) {
      if (task.status === 'pending' || task.status === 'processing') {
        active += 1;
      } else if (task.status === 'completed') {
        completed += 1;
      } else if (task.status === 'failed') {
        failed += 1;
      }
    }
    return { active, completed, failed };
  }, [query.data]);

  return {
    tasks: query.data ?? [],
    isLoading: query.isLoading,
    isRefreshing: query.isRefetching && !query.isLoading,
    isError: query.isError,
    errorMessage: query.error ? query.error.message : null,
    refetch: () => {
      void query.refetch();
    },
    refresh,
    activeCount: stats.active,
    completedCount: stats.completed,
    failedCount: stats.failed,
  };
}