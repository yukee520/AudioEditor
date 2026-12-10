import { apiClient } from '@/api/client';
import type {
  BatchReportDto,
  ReportListResponseDto,
  ReportResponseDto,
} from '@/api/types';
import type { BatchReport, ReportEntry } from '@/types/report';

function mapEntry(dto: BatchReportDto['entries'][number]): ReportEntry {
  return {
    id: dto.id,
    taskId: dto.taskId,
    fileName: dto.fileName,
    mode: dto.mode,
    originalLufs: dto.originalLufs,
    targetLufs: dto.targetLufs,
    outputTruePeakDb: dto.outputTruePeakDb,
    durationMs: dto.durationMs,
    processingTimeMs: dto.processingTimeMs,
    outputName: dto.outputName,
    status: dto.status,
    warning: dto.warning,
    createdAt: dto.createdAt,
  };
}

function mapReport(dto: BatchReportDto): BatchReport {
  return {
    id: dto.id,
    createdAt: dto.createdAt,
    mode: dto.mode,
    totalFiles: dto.totalFiles,
    completedFiles: dto.completedFiles,
    failedFiles: dto.failedFiles,
    entries: dto.entries.map(mapEntry),
  };
}

export async function listReports(): Promise<BatchReport[]> {
  const response = await apiClient.get<ReportListResponseDto>('/reports');
  return response.data.reports.map(mapReport);
}

export async function getReport(reportId: string): Promise<BatchReport> {
  const response = await apiClient.get<ReportResponseDto>(`/reports/${reportId}`);
  return mapReport(response.data.report);
}