import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { launchImageLibrary } from 'react-native-image-picker';
import type { Asset } from 'react-native-image-picker';
import { isSupportedAudioMime, type AudioFile } from '@/types/audio';
import { generateId } from '@/utils/id';

export interface UseAudioPickerResult {
  isPicking: boolean;
  pickAudioFiles: () => Promise<AudioFile[]>;
}

function toAudioFile(asset: Asset): AudioFile | null {
  if (!asset.uri) {
    return null;
  }
  const mimeType = asset.type ?? null;
  if (mimeType !== null && !isSupportedAudioMime(mimeType)) {
    return null;
  }
  const fallbackName = asset.fileName ?? asset.uri.split('/').pop() ?? 'Unknown audio';
  return {
    id: generateId('audio'),
    uri: asset.uri,
    name: fallbackName,
    mimeType,
    sizeBytes: typeof asset.fileSize === 'number' ? asset.fileSize : null,
    durationMs: typeof asset.duration === 'number' ? Math.round(asset.duration * 1000) : null,
    source: 'library',
    addedAt: Date.now(),
  };
}

export function useAudioPicker(): UseAudioPickerResult {
  const [isPicking, setIsPicking] = useState<boolean>(false);

  const pickAudioFiles = useCallback(async (): Promise<AudioFile[]> => {
    setIsPicking(true);
    try {
      const result = await launchImageLibrary({
        mediaType: 'audio',
        selectionLimit: 0,
        includeBase64: false,
      });

      if (result.didCancel) {
        return [];
      }

      if (result.errorCode) {
        Alert.alert(
          'Could not open library',
          result.errorMessage ?? 'The media library could not be opened. Please try again.',
        );
        return [];
      }

      const assets = result.assets ?? [];
      if (assets.length === 0) {
        return [];
      }

      const mapped: AudioFile[] = [];
      let unsupportedCount = 0;
      for (const asset of assets) {
        const file = toAudioFile(asset);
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
    } catch {
      Alert.alert('Unexpected error', 'Something went wrong while picking audio files.');
      return [];
    } finally {
      setIsPicking(false);
    }
  }, []);

  return { isPicking, pickAudioFiles };
}