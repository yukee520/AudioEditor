import { apiClient } from '@/api/client';
import type { TimeRange } from '@/types/narration';

export interface SeparateResult {
  jobId: string;
}

export interface FinalizeResult {
  outputUrl: string;
}

function absoluteUrl(path: string): string {
  if (path.startsWith('http')) {
    return path;
  }
  const base = apiClient.defaults.baseURL ?? '';
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function separateAudio(
  uri: string,
  name: string,
  mimeType: string | null,
): Promise<SeparateResult> {
  const form = new FormData();
  form.append('file', {
    uri,
    name,
    type: mimeType ?? 'audio/mpeg',
  } as unknown as Blob);
  const response = await apiClient.post<SeparateResult>('/api/separate', form, {
    headers: { 'Content-Type': undefined } as unknown as Record<string, string>,
    transformRequest: (data) => data,
  });
  return { jobId: response.data.jobId };
}

export async function muteAndMix(
  jobId: string,
  ranges: TimeRange[],
  useBreathProcessed: boolean,
): Promise<FinalizeResult> {
  const form = new FormData();
  form.append('job_id', jobId);
  form.append(
    'ranges',
    JSON.stringify(ranges.map((r) => ({ startMs: r.startMs, endMs: r.endMs }))),
  );
  form.append('use_breath_processed', useBreathProcessed ? 'true' : 'false');
  const response = await apiClient.post<{ outputUrl: string }>('/api/mute-and-mix', form, {
    headers: { 'Content-Type': undefined } as unknown as Record<string, string>,
    transformRequest: (data) => data,
  });
  return { outputUrl: absoluteUrl(response.data.outputUrl) };
}
