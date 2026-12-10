import type { ProcessConfig, TaskStage, TaskStatus } from '@/types/process';

export interface TaskProgress {
  stage: TaskStage;
  percent: number;
  message: string;
}

export interface TaskError {
  code: string;
  message: string;
}

export interface TaskResult {
  outputUri: string | null;
  outputName: string | null;
  originalLufs: number | null;
  targetLufs: number | null;
  outputTruePeakDb: number | null;
  durationMs: number | null;
  fileSizeBytes: number | null;
}

export interface Task {
  id: string;
  fileName: string;
  sourceUri: string;
  config: ProcessConfig;
  status: TaskStatus;
  progress: TaskProgress;
  stageHistory: TaskStage[];
  result: TaskResult | null;
  error: TaskError | null;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

export function isTaskActive(task: Task): boolean {
  return task.status === 'pending' || task.status === 'processing';
}

export function getTaskDisplayPercent(task: Task): number {
  if (task.status === 'completed') {
    return 100;
  }
  const clamped = Math.max(0, Math.min(100, task.progress.percent));
  return Math.round(clamped);
}