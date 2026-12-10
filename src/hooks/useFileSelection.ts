import { useCallback, useMemo } from 'react';
import { Alert } from 'react-native';
import { useSelectionStore } from '@/store/useSelectionStore';
import type { AudioFile } from '@/types/audio';

export interface UseFileSelectionResult {
  files: AudioFile[];
  count: number;
  totalSizeBytes: number;
  addFiles: (incoming: AudioFile[]) => number;
  removeFile: (id: string) => void;
  clear: () => void;
  hasFile: (id: string) => boolean;
}

export function useFileSelection(): UseFileSelectionResult {
  const files = useSelectionStore((state) => state.files);
  const addFilesAction = useSelectionStore((state) => state.addFiles);
  const removeFileAction = useSelectionStore((state) => state.removeFile);
  const clearAction = useSelectionStore((state) => state.clear);

  const addFiles = useCallback(
    (incoming: AudioFile[]): number => {
      if (incoming.length === 0) {
        return 0;
      }
      const existingUris = new Set(files.map((file) => file.uri));
      const uniqueIncoming = incoming.filter((file) => !existingUris.has(file.uri));
      const skipped = incoming.length - uniqueIncoming.length;

      if (uniqueIncoming.length === 0) {
        Alert.alert('Nothing added', 'All selected files are already in the list.');
        return 0;
      }

      addFilesAction(uniqueIncoming);
      if (skipped > 0) {
        Alert.alert(
          'Duplicates skipped',
          `${skipped} file${skipped === 1 ? ' was' : 's were'} already in the list.`,
        );
      }
      return uniqueIncoming.length;
    },
    [addFilesAction, files],
  );

  const removeFile = useCallback(
    (id: string): void => {
      removeFileAction(id);
    },
    [removeFileAction],
  );

  const clear = useCallback((): void => {
    if (files.length === 0) {
      return;
    }
    Alert.alert('Clear selection', 'Remove all selected files from the list?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', style: 'destructive', onPress: clearAction },
    ]);
  }, [clearAction, files.length]);

  const totalSizeBytes = useMemo<number>(
    () => files.reduce((sum, file) => sum + (file.sizeBytes ?? 0), 0),
    [files],
  );

  const hasFile = useCallback(
    (id: string): boolean => files.some((file) => file.id === id),
    [files],
  );

  return {
    files,
    count: files.length,
    totalSizeBytes,
    addFiles,
    removeFile,
    clear,
    hasFile,
  };
}