import { create } from 'zustand';
import type { AudioFile } from '@/types/audio';
import { DEFAULT_PROCESS_CONFIG, type ProcessConfig } from '@/types/process';

interface TaskDraftState {
  files: AudioFile[];
  config: ProcessConfig;
  setFiles: (files: AudioFile[]) => void;
  setConfig: (config: ProcessConfig) => void;
  reset: () => void;
}

export const useTaskDraftStore = create<TaskDraftState>()((set) => ({
  files: [],
  config: DEFAULT_PROCESS_CONFIG,
  setFiles: (files: AudioFile[]): void => {
    set({ files });
  },
  setConfig: (config: ProcessConfig): void => {
    set({ config });
  },
  reset: (): void => {
    set({ files: [], config: DEFAULT_PROCESS_CONFIG });
  },
}));