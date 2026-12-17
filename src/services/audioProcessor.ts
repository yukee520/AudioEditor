import RNFS from 'react-native-fs';
import { extractAudioFromVideo, type ExtractResult } from '@/services/videoAudioExtractor';

export interface CompressResult {
  outputUri: string;
  success: boolean;
  error: string | null;
}

/**
 * 视频 → 音频（无损搬运 AAC 音轨）
 * 输出 .m4a 文件，供上传到 Space。
 */
export async function extractAudioForUpload(
  inputUri: string,
  jobId: string,
): Promise<CompressResult> {
  const dir = `${RNFS.DocumentDirectoryPath}/upload`;
  if (!(await RNFS.exists(dir))) {
    await RNFS.mkdir(dir);
  }
  const outPath = `${dir}/${jobId}_upload.m4a`;

  const result: ExtractResult = await extractAudioFromVideo(inputUri, outPath);
  if (!result.success) {
    return { outputUri: '', success: false, error: result.error };
  }
  return { outputUri: result.outputUri, success: true, error: null };
}

export async function downloadStem(
  url: string,
  jobId: string,
  stemName: 'vocals' | 'accompaniment',
): Promise<string> {
  const dir = `${RNFS.DocumentDirectoryPath}/job_${jobId}`;
  if (!(await RNFS.exists(dir))) {
    await RNFS.mkdir(dir);
  }
  const outPath = `${dir}/${stemName}.wav`;
  const res = await RNFS.downloadFile({ fromUrl: url, toFile: outPath }).promise;
  if (res.statusCode >= 200 && res.statusCode < 300) {
    return `file://${outPath}`;
  }
  throw new Error(`Failed to download ${stemName}: HTTP ${res.statusCode}`);
}

export function cleanupJobDir(jobId: string): void {
  const dir = `${RNFS.DocumentDirectoryPath}/job_${jobId}`;
  RNFS.exists(dir)
    .then((exists) => {
      if (exists) RNFS.unlink(dir).catch(() => {});
    })
    .catch(() => {});
}
