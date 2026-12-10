import type { ProcessConfig, TaskStage, TaskStatus } from '@/types/process';

export interface CreateTaskRequest {
  fileName: string;
  sourceUri: string;
  config: ProcessConfig;
}

export interface TaskProgressDto {
  stage: TaskStage;
  percent: number;
  message: string;
}

export interface TaskResultDto {
  outputUri: string | null;
  outputName: string | null;
  originalLufs: number | null;
  targetLufs: number | null;
  outputTruePeakDb: number | null;
  durationMs: number | null;
  fileSizeBytes: number | null;
}

export interface TaskErrorDto {
  code: string;
  message: string;
}

export interface TaskDto {
  id: string;
  fileName: string;
  sourceUri: string;
  config: ProcessConfig;
  status: TaskStatus;
  progress: TaskProgressDto;
  stageHistory: TaskStage[];
  result: TaskResultDto | null;
  error: TaskErrorDto | null;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  completedAt: number | null;
}

export interface TaskListResponseDto {
  tasks: TaskDto[];
}

export interface TaskResponseDto {
  task: TaskDto;
}

export interface ReportEntryDto {
  id: string;
  taskId: string;
  fileName: string;
  mode: ProcessConfig['mode'];
  originalLufs: number | null;
  targetLufs: number;
  outputTruePeakDb: number | null;
  durationMs: number | null;
  processingTimeMs: number | null;
  outputName: string | null;
  status: 'completed' | 'failed' | 'cancelled';
  warning: string | null;
  createdAt: number;
}

export interface BatchReportDto {
  id: string;
  createdAt: number;
  mode: ProcessConfig['mode'];
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  entries: ReportEntryDto[];
}

export interface ReportListResponseDto {
  reports: BatchReportDto[];
}

export interface ReportResponseDto {
  report: BatchReportDto;
}

export interface ApiErrorDto {
  code: string;
  message: string;
}