import { NativeModules } from 'react-native';

interface UploadServiceNative {
  startJob(jobId: string, audioPath: string, fileName: string): Promise<boolean>;
  getJobs(): Promise<string>;
  removeJob(jobId: string): Promise<boolean>;
}

const { UploadService } = NativeModules as {
  UploadService?: UploadServiceNative;
};

export interface ServiceJob {
  jobId: string;
  localJobId?: string;
  status: 'uploading' | 'separating' | 'review_ready' | 'failed';
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  error: string | null;
  updatedAt: number;
}

export async function startUploadJob(
  jobId: string,
  audioPath: string,
  fileName: string,
): Promise<boolean> {
  if (!UploadService) {
    throw new Error('UploadService native module not available');
  }
  return UploadService.startJob(jobId, audioPath, fileName);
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
