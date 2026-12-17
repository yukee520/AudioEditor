import { NativeModules } from 'react-native';

interface UploadServiceNative {
  startJob(jobId: string, audioPath: string, fileName: string): Promise<boolean>;
  getJobs(): Promise<string>;
}

const { UploadService } = NativeModules as {
  UploadService?: UploadServiceNative;
};

export interface ServiceJob {
  jobId: string;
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
  if (!UploadService) {
    return [];
  }
  try {
    const raw = await UploadService.getJobs();
    const parsed = JSON.parse(raw) as ServiceJob[];
    return parsed;
  } catch {
    return [];
  }
}
