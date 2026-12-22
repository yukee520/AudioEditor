import { apiClient } from '@/api/client';

export type RemoteJobStatus =
  | 'queued'
  | 'separating'
  | 'suppressing_breath'
  | 'normalizing'
  | 'detecting_speech'
  | 'transcribing'
  | 'review_ready'
  | 'mixing'
  | 'completed'
  | 'failed';

export type JobMode = 'song' | 'voice';

export interface AutoSpeechRange {
  startMs: number;
  endMs: number;
}

export interface TranscriptSegment {
  startMs: number;
  endMs: number;
  text: string;
}

export interface RemoteJob {
  jobId: string;
  fileName: string | null;
  mode: JobMode;
  status: RemoteJobStatus;
  vocalsUrl: string | null;
  accompanimentUrl: string | null;
  fullMixUrl: string | null;
  outputUrl: string | null;
  autoSpeechRanges: AutoSpeechRange[];
  transcript: TranscriptSegment[];
  error: string | null;
  createdAt: number | null;
  updatedAt: number | null;
}

interface JobsListResponse {
  tasks: RemoteJob[];
}

function absoluteUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('http')) return path;
  const base = apiClient.defaults.baseURL ?? '';
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

function normalizeJob(job: RemoteJob): RemoteJob {
  return {
    ...job,
    mode: job.mode ?? 'song',
    vocalsUrl: absoluteUrl(job.vocalsUrl),
    accompanimentUrl: absoluteUrl(job.accompanimentUrl),
    fullMixUrl: absoluteUrl(job.fullMixUrl),
    outputUrl: absoluteUrl(job.outputUrl),
    autoSpeechRanges: job.autoSpeechRanges ?? [],
    transcript: job.transcript ?? [],
  };
}

export async function listJobs(): Promise<RemoteJob[]> {
  const response = await apiClient.get<JobsListResponse>('/api/jobs');
  return response.data.tasks.map(normalizeJob);
}

export async function deleteJob(jobId: string): Promise<void> {
  await apiClient.delete(`/api/jobs/${jobId}`);
}
