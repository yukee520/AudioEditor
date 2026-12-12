import type { AudioFile } from '@/types/audio';
import type { ProcessConfig } from '@/types/process';
import type { NarrationMarker } from '@/types/narration';

export type RootStackParamList = {
  Tabs: undefined;
  FilePicker: undefined;
  ProcessConfig: undefined;
  TaskDetail: { taskId: string };
  NarrationMarker: {
    audioFile: AudioFile;
    existingMarker: NarrationMarker | null;
    jobId: string;
    vocalsUrl: string;
    accompanimentUrl: string;
  };
};

export type TabParamList = {
  Home: undefined;
  Tasks: undefined;
  Reports: undefined;
  Settings: undefined;
};

export interface PendingTaskDraft {
  files: AudioFile[];
  config: ProcessConfig;
}
