import { create } from 'zustand';
import type { AudioFile } from '@/types/audio';

interface SelectionState {
  files: AudioFile[];
  addFiles: (files: AudioFile[]) => void;
  removeFile: (id: string) => void;
  clear: () => void;
}

export const useSelectionStore = create<SelectionState>()((set) => ({
  files: [],
  addFiles: (incoming: AudioFile[]): void => {
    if (incoming.length === 0) {
      return;
    }
    set((state) => {
      const existingUris = new Set(state.files.map((file) => file.uri));
      const unique = incoming.filter((file) => !existingUris.has(file.uri));
      if (unique.length === 0) {
        return state;
      }
      return { files: [...state.files, ...unique] };
    });
  },
  removeFile: (id: string): void => {
    set((state) => ({ files: state.files.filter((file) => file.id !== id) }));
  },
  clear: (): void => {
    set({ files: [] });
  },
}));