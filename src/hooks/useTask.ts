import { useMemo } from 'react';
import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { getTask } from '@/api/tasks';
import type { Task } from '@/types/task';

export interface UseTaskResult {
  task: Task | null;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  refetch: () => void;
}

export function useTask(taskId: string | null): UseTaskResult {
  const query: UseQueryResult<Task, Error> = useQuery<Task, Error>({
    queryKey: ['task', taskId],
    queryFn: () => {
      if (taskId === null) {
        throw new Error('Task id is missing.');
      }
      return getTask(taskId);
    },
    enabled: taskId !== null,
    staleTime: 3000,
    refetchInterval: (queryResult) => {
      const data = queryResult.state.data;
      if (!data) {
        return false;
      }
      return data.status === 'pending' || data.status === 'processing' ? 3000 : false;
    },
    retry: 1,
  });

  const task = useMemo<Task | null>(() => query.data ?? null, [query.data]);

  return {
    task,
    isLoading: query.isLoading,
    isError: query.isError,
    errorMessage: query.error ? query.error.message : null,
    refetch: () => {
      void query.refetch();
    },
  };
}
