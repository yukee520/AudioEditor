import { Video } from 'react-native-compressor';
import RNFS from 'react-native-fs';

export interface CompressResult {
  outputUri: string;
  success: boolean;
  error: string | null;
}

function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
}

/**
 * 视频压缩到较小体积，供上传到 Space 做进一步处理。
 * 注意：这里输出的仍是视频文件（含视频轨），
 * Space 端会用 FFmpeg -vn 抽取音轨。
 */
export async function compressVideoForUpload(
  inputUri: string,
  jobId: string,
): Promise<CompressResult> {
  const input = stripFileScheme(inputUri);
  const dir = `${RNFS.DocumentDirectoryPath}/upload`;
  if (!(await RNFS.exists(dir))) {
    await RNFS.mkdir(dir);
  }
  const outPath = `${dir}/${jobId}_compressed.mp4`;

  try {
    const result = await Video.compress(
      input,
      {
        compressionMethod: 'auto',
        minimumFileSizeForCompression: 1024 * 1024,
      },
      (progress: number) => {
        console.log('compress progress', Math.round(progress * 100));
      },
    );
    return { outputUri: `file://${result}`, success: true, error: null };
  } catch (e) {
    return {
      outputUri: '',
      success: false,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}

export async function cleanupJobDir(jobId: string): Promise<void> {
  const dir = `${RNFS.DocumentDirectoryPath}/job_${jobId}`;
  try {
    if (await RNFS.exists(dir)) {
      await RNFS.unlink(dir);
    }
  } catch {
    // ignore
  }
}
