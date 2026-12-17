import { NativeModules } from 'react-native';

interface VideoAudioExtractorNative {
  extractAudio(inputUri: string, outputPath: string): Promise<string>;
}

const { VideoAudioExtractor } = NativeModules as {
  VideoAudioExtractor?: VideoAudioExtractorNative;
};

export interface ExtractResult {
  outputUri: string;
  success: boolean;
  error: string | null;
}

export async function extractAudioFromVideo(
  inputUri: string,
  outputPath: string,
): Promise<ExtractResult> {
  try {
    if (!VideoAudioExtractor) {
      return {
        outputUri: '',
        success: false,
        error: 'VideoAudioExtractor native module is not available',
      };
    }
    const result = await VideoAudioExtractor.extractAudio(inputUri, outputPath);
    return { outputUri: result, success: true, error: null };
  } catch (e) {
    return {
      outputUri: '',
      success: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
