import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import DocumentPicker, {
  isCancel,
  type DocumentPickerResponse,
} from 'react-native-document-picker';
import { isSupportedAudioMime, type AudioFile } from '@/types/audio';
import { generateId } from '@/utils/id';

export interface UseAudioPickerResult {
  isPicking: boolean;
  pickAudioFiles: () => Promise<AudioFile[]>;
}

function toAudioFile(doc: DocumentPickerResponse): AudioFile | null {
  if (!doc.uri) {
    return null;
  }
  const mimeType = doc.type ?? null;
  if (mimeType !== null && !isSupportedAudioMime(mimeType)) {
    return null;
  }
  const fallbackName = doc.name ?? doc.uri.split('/').pop() ?? 'Unknown audio';
  return {
    id: generateId('audio'),
    uri: doc.uri,
    name: fallbackName,
    mimeType,
    sizeBytes: typeof doc.size === 'number' ? doc.size : null,
    durationMs: null,
    source: 'library',
    addedAt: Date.now(),
  };
}

export function useAudioPicker(): UseAudioPickerResult {
  const [isPicking, setIsPicking] = useState<boolean>(false);

  const pickAudioFiles = useCallback(async (): Promise<AudioFile[]> => {
    setIsPicking(true);
    try {
      const results = await DocumentPicker.pick({
        type: [DocumentPicker.types.audio],
        allowMultiSelection: true,
        copyTo: 'documentDirectory',
      });

      if (results.length === 0) {
        return [];
      }

      const mapped: AudioFile[] = [];
      let unsupportedCount = 0;
      for (const doc of results) {
        const file = toAudioFile(doc);
        if (file === null) {
          unsupportedCount += 1;
        } else {
          mapped.push(file);
        }
      }

      if (unsupportedCount > 0) {
        Alert.alert(
          'Some files were skipped',
          `${unsupportedCount} file${unsupportedCount === 1 ? '' : 's'} had an unsupported audio format.`,
        );
      }

      return mapped;
    } catch (error) {
      if (isCancel(error)) {
        return [];
      }
      Alert.alert(
        'Could not open file picker',
        'The system file picker could not be opened. Please try again.',
      );
      return [];
    } finally {
      setIsPicking(false);
    }
  }, []);

  return { isPicking, pickAudioFiles };
}
