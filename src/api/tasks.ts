import { apiClient } from '@/api/client';
import type { JobMode } from '@/api/jobs';
import type { TimeRange } from '@/types/narration';

export interface SeparateResult {
  jobId: string;
}

export interface FinalizeResult {
  outputUrl: string;
}

export type ReverbLevel = 'none' | 'light' | 'medium';
export type CompressionLevel = 'off' | 'light' | 'medium';

export interface MixOptions {
  loudnessTarget: number;
  reverbLevel: ReverbLevel;
  mixBalanceDb: number;
  compression: CompressionLevel;
  brightnessDb: number;
  truePeak: number;
}

function absoluteUrl(path: string): string {
  if (path.startsWith('http')) return path;
  const base = apiClient.defaults.baseURL ?? '';
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function separateAudio(
  uri: string,
  name: string,
  mimeType: string | null,
  mode: JobMode,
): Promise<SeparateResult> {
  const form = new FormData();
  form.append('file', { uri, name, type: mimeType ?? 'application/octet-stream' } as unknown as Blob);
  form.append('mode', mode);
  const response = await apiClient.post<SeparateResult>('/api/separate', form, {
    headers: { 'Content-Type': undefined } as unknown as Record<string, string>,
    transformRequest: (data) => data,
    timeout: 300000,
  });
  return { jobId: response.data.jobId };
}

export async function previewMix(
  jobId: string,
  ranges: TimeRange[],
  options: MixOptions,
): Promise<FinalizeResult> {
  const form = new FormData();
  form.append('job_id', jobId);
  form.append('ranges', JSON.stringify(ranges.map((r) => ({ startMs: r.startMs, endMs: r.endMs }))));
  form.append('loudness_target', String(options.loudnessTarget));
  form.append('reverb_level', options.reverbLevel);
  form.append('mix_balance_db', String(options.mixBalanceDb));
  form.append('compression', options.compression);
  form.append('brightness_db', String(options.brightnessDb));
  form.append('true_peak', String(options.truePeak));
  const response = await apiClient.post<{ outputUrl: string }>('/api/preview-mix', form, {
    headers: { 'Content-Type': undefined } as unknown as Record<string, string>,
    transformRequest: (data) => data,
    timeout: 300000,
  });
  return { outputUrl: absoluteUrl(response.data.outputUrl) };
}

export async function muteAndMix(
  jobId: string,
  ranges: TimeRange[],
  useBreathProcessed: boolean,
  options: MixOptions,
): Promise<FinalizeResult> {
  const form = new FormData();
  form.append('job_id', jobId);
  form.append('ranges', JSON.stringify(ranges.map((r) => ({ startMs: r.startMs, endMs: r.endMs }))));
  form.append('use_breath_processed', useBreathProcessed ? 'true' : 'false');
  form.append('loudness_target', String(options.loudnessTarget));
  form.append('reverb_level', options.reverbLevel);
  form.append('mix_balance_db', String(options.mixBalanceDb));
  form.append('compression', options.compression);
  form.append('brightness_db', String(options.brightnessDb));
  form.append('true_peak', String(options.truePeak));
  const response = await apiClient.post<{ outputUrl: string }>('/api/mute-and-mix', form, {
    headers: { 'Content-Type': undefined } as unknown as Record<string, string>,
    transformRequest: (data) => data,
    timeout: 300000,
  });
  return { outputUrl: absoluteUrl(response.data.outputUrl) };
}
