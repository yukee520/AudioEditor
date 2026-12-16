import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import DocumentPicker, { isCancel, type DocumentPickerResponse } from 'react-native-document-picker';
import type { AudioFile } from '@/types/audio';
import { generateId } from '@/utils/id';

const ALLOWED = [
  DocumentPicker.types.audio,
  DocumentPicker.types.video,
];

export interface UseAudioPickerResult {
  isPicking: boolean;
  pickAudioFiles: () => Promise<AudioFile[]>;
}

function toMediaFile(doc: DocumentPickerResponse): AudioFile | null {
  if (!doc.uri) return null;
  const mimeType = doc.type ?? null;
  const name = doc.name ?? doc.uri.split('/').pop() ?? 'Unknown media';
  return {
    id: generateId('audio'),
    uri: doc.uri,
    name,
    mimeType,
    sizeBytes: typeof doc.size === 'number' ? doc.size : null,
    durationMs: null,
    source: 'library',
    addedAt: Date.now(),
  };
}

export function useAudioPicker(): UseAudioPickerResult {
  const [isPicking, setIsPicking] = useState(false);

  const pickAudioFiles = useCallback(async (): Promise<AudioFile[]> => {
    setIsPicking(true);
    try {
      const results = await DocumentPicker.pick({
        type: ALLOWED,
        allowMultiSelection: false,
        copyTo: 'documentDirectory',
      });
      const mapped: AudioFile[] = [];
      for (const doc of results) {
        const file = toMediaFile(doc);
        if (file) mapped.push(file);
      }
      return mapped;
    } catch (error) {
      if (isCancel(error)) return [];
      Alert.alert('Could not open file picker', 'Please try again.');
      return [];
    } finally {
      setIsPicking(false);
    }
  }, []);

  return { isPicking, pickAudioFiles };
}
