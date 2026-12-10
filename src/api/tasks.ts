import { apiClient } from '@/api/client';
import type {
  CreateTaskRequest,
  TaskDto,
  TaskListResponseDto,
  TaskResponseDto,
} from '@/api/types';
import type { Task } from '@/types/task';

function mapTask(dto: TaskDto): Task {
  return {
    id: dto.id,
    fileName: dto.fileName,
    sourceUri: dto.sourceUri,
    config: dto.config,
    status: dto.status,
    progress: {
      stage: dto.progress.stage,
      percent: dto.progress.percent,
      message: dto.progress.message,
    },
    stageHistory: dto.stageHistory,
    result: dto.result,
    error: dto.error,
    createdAt: dto.createdAt,
    updatedAt: dto.updatedAt,
    startedAt: dto.startedAt,
    completedAt: dto.completedAt,
  };
}

export async function createTask(payload: CreateTaskRequest): Promise<Task> {
  const response = await apiClient.post<TaskResponseDto>('/tasks', payload);
  return mapTask(response.data.task);
}

export async function listTasks(): Promise<Task[]> {
  const response = await apiClient.get<TaskListResponseDto>('/tasks');
  return response.data.tasks.map(mapTask);
}

export async function getTask(taskId: string): Promise<Task> {
  const response = await apiClient.get<TaskResponseDto>(`/tasks/${taskId}`);
  return mapTask(response.data.task);
}

export async function cancelTask(taskId: string): Promise<Task> {
  const response = await apiClient.post<TaskResponseDto>(`/tasks/${taskId}/cancel`);
  return mapTask(response.data.task);
}

export async function retryTask(taskId: string): Promise<Task> {
  const response = await apiClient.post<TaskResponseDto>(`/tasks/${taskId}/retry`);
  return mapTask(response.data.task);
}

export async function deleteTask(taskId: string): Promise<void> {
  await apiClient.delete(`/tasks/${taskId}`);
}