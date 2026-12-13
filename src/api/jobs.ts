import { apiClient } from '@/api/client';

export type RemoteJobStatus =
  | 'queued'
  | 'separating'
  | 'separated'
  | 'mixing'
  | 'completed'
  | 'failed';

export interface RemoteJob {
  jobId: string;
  fileName: string | null;
  status: RemoteJobStatus;
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  outputUrl: string | null;
  error: string | null;
  createdAt: number | null;
  updatedAt: number | null;
}

interface JobsListResponse {
  tasks: RemoteJob[];
}

function absoluteUrl(path: string | null): string | null {
  if (!path) {
    return null;
  }
  if (path.startsWith('http')) {
    return path;
  }
  const base = apiClient.defaults.baseURL ?? '';
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function normalizeJob(job: RemoteJob): RemoteJob {
  return {
    ...job,
    vocalsUrl: absoluteUrl(job.vocalsUrl),
    accompanimentUrl: absoluteUrl(job.accompanimentUrl),
    outputUrl: absoluteUrl(job.outputUrl),
  };
}

export async function listJobs(): Promise<RemoteJob[]> {
  const response = await apiClient.get<JobsListResponse>('/api/jobs');
  return response.data.tasks.map(normalizeJob);
}

export async function getJob(jobId: string): Promise<RemoteJob> {
  const response = await apiClient.get<RemoteJob>(`/api/jobs/${jobId}`);
  return normalizeJob(response.data);
}
