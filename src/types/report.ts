import type { ProcessMode } from '@/types/process';

export interface ReportEntry {
  id: string;
  taskId: string;
  fileName: string;
  mode: ProcessMode;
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

export interface BatchReport {
  id: string;
  createdAt: number;
  mode: ProcessMode;
  totalFiles: number;
  completedFiles: number;
  failedFiles: number;
  entries: ReportEntry[];
}

export function getReportSuccessRate(report: BatchReport): number {
  if (report.totalFiles <= 0) {
    return 0;
  }
  return Math.round((report.completedFiles / report.totalFiles) * 100);
}

export function getLufsDeltaLabel(entry: ReportEntry): string {
  if (entry.originalLufs === null) {
    return 'N/A';
  }
  const delta = entry.targetLufs - entry.originalLufs;
  const sign = delta > 0 ? '+' : '';
  return `${entry.originalLufs.toFixed(1)} → ${entry.targetLufs.toFixed(1)} LUFS (${sign}${delta.toFixed(1)})`;
}