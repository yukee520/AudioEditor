export type ProcessMode = 'normalize_only' | 'instrumental' | 'full_pipeline';

export type BreathAttenuation = 12 | 24 | 48;

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export type TaskStage =
  | 'queued'
  | 'separation'
  | 'narration'
  | 'breath_suppression'
  | 'loudness'
  | 'encoding'
  | 'finished';

export interface ProcessConfig {
  mode: ProcessMode;
  targetLufs: number;
  truePeakDb: number;
  loudnessRange: number;
  removeVocals: boolean;
  suppressBreath: boolean;
  breathAttenuation: BreathAttenuation;
  outputBitrateKbps: number;
  sampleRateHz: number;
  highQualitySeparation: boolean;
}

export const DEFAULT_PROCESS_CONFIG: ProcessConfig = {
  mode: 'normalize_only',
  targetLufs: -16,
  truePeakDb: -1.5,
  loudnessRange: 11,
  removeVocals: false,
  suppressBreath: false,
  breathAttenuation: 24,
  outputBitrateKbps: 256,
  sampleRateHz: 48000,
  highQualitySeparation: false,
};

export const PROCESS_MODE_LABELS: Record<ProcessMode, string> = {
  normalize_only: 'Normalize only',
  instrumental: 'Remove vocals',
  full_pipeline: 'Full pipeline',
};

export const PROCESS_MODE_DESCRIPTIONS: Record<ProcessMode, string> = {
  normalize_only: 'Unify loudness to the target level and export as m4a.',
  instrumental: 'Separate stems with Demucs and keep the instrumental track.',
  full_pipeline: 'Separation, breath suppression, loudness normalization and encoding.',
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pending',
  processing: 'Processing',
  completed: 'Completed',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

export const TASK_STAGE_LABELS: Record<TaskStage, string> = {
  queued: 'Queued',
  separation: 'Separating stems',
  narration: 'Handling narration',
  breath_suppression: 'Suppressing breath sounds',
  loudness: 'Normalizing loudness',
  encoding: 'Encoding m4a',
  finished: 'Finished',
};

export const BREATH_ATTENUATION_OPTIONS: readonly BreathAttenuation[] = [12, 24, 48];

export function getStagesForMode(mode: ProcessMode): TaskStage[] {
  switch (mode) {
    case 'normalize_only':
      return ['queued', 'loudness', 'encoding', 'finished'];
    case 'instrumental':
      return ['queued', 'separation', 'loudness', 'encoding', 'finished'];
    case 'full_pipeline':
      return ['queued', 'separation', 'narration', 'breath_suppression', 'loudness', 'encoding', 'finished'];
    default:
      return ['queued', 'loudness', 'encoding', 'finished'];
  }
}

export function isTaskStatusActive(status: TaskStatus): boolean {
  return status === 'pending' || status === 'processing';
}