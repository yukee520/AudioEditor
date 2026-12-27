import { NativeModules } from 'react-native';

interface UploadServiceNative {
  startJob(
    jobId: string,
    audioPath: string,
    fileName: string,
    mode: string,
    loudnessTarget: number,
    compression: string,
  ): Promise<boolean>;
  getJobs(): Promise<string>;
  removeJob(jobId: string): Promise<boolean>;
  getDebugLog(): Promise<string>;
  clearDebugLog(): Promise<boolean>;
}

const { UploadService } = NativeModules as {
  UploadService?: UploadServiceNative;
};

export interface ServiceJob {
  jobId: string;
  localJobId?: string;
  mergedId?: string;
  status: 'uploading' | 'separating' | 'review_ready' | 'completed' | 'failed';
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  outputUrl?: string | null;
  error: string | null;
  updatedAt: number;
}

export async function startUploadJob(
  jobId: string,
  audioPath: string,
  fileName: string,
  mode: string,
  loudnessTarget: number,
  compression: string,
): Promise<boolean> {
  if (!UploadService) {
    throw new Error('UploadService native module not available');
  }
  return UploadService.startJob(jobId, audioPath, fileName, mode, loudnessTarget, compression);
}

export async function getServiceJobs(): Promise<ServiceJob[]> {
  if (!UploadService) return [];
  try {
    const raw = await UploadService.getJobs();
    return JSON.parse(raw) as ServiceJob[];
  } catch {
    return [];
  }
}

export async function removeServiceJob(jobId: string): Promise<void> {
  if (!UploadService) return;
  try {
    await UploadService.removeJob(jobId);
  } catch {}
}

export async function getUploadDebugLog(): Promise<string> {
  if (!UploadService) return '(UploadService module not available)';
  try {
    return await UploadService.getDebugLog();
  } catch (e) {
    return `(error reading debug log: ${String(e)})`;
  }
}

export async function clearUploadDebugLog(): Promise<void> {
  if (!UploadService) return;
  try {
    await UploadService.clearDebugLog();
  } catch {}
}
