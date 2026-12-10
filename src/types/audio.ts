export type AudioFileSource = 'library' | 'files' | 'imported';

export interface AudioFile {
  id: string;
  uri: string;
  name: string;
  mimeType: string | null;
  sizeBytes: number | null;
  durationMs: number | null;
  source: AudioFileSource;
  addedAt: number;
}

export const AUDIO_MIME_TYPES: readonly string[] = [
  'audio/mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/x-wav',
  'audio/flac',
  'audio/ogg',
  'audio/opus',
] as const;

export function isSupportedAudioMime(mimeType: string | null | undefined): boolean {
  if (!mimeType) {
    return false;
  }
  const normalized = mimeType.toLowerCase();
  return AUDIO_MIME_TYPES.some((allowed) => normalized === allowed);
}