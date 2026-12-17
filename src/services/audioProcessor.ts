import { FFmpegKit, ReturnCode } from 'ffmpeg-kit-react-native';
import RNFS from 'react-native-fs';
import type { TimeRange } from '@/types/narration';

export interface ProcessResult {
  outputPath: string;
  success: boolean;
  error: string | null;
}

function runFFmpeg(args: string[]): Promise<{ success: boolean; output: string }> {
  return new Promise((resolve) => {
    FFmpegKit.executeAsync(
      args,
      async (session) => {
        const code = await session.getReturnCode();
        const output = await session.getAllLogsAsString();
        resolve({ success: ReturnCode.isSuccess(code), output: output ?? '' });
      },
    );
  });
}

export async function ensureDir(name: string): Promise<string> {
  const dir = `${RNFS.DocumentDirectoryPath}/${name}`;
  if (!(await RNFS.exists(dir))) {
    await RNFS.mkdir(dir);
  }
  return dir;
}

function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? uri.replace('file://', '') : uri;
}

/**
 * 视频/音频 → 44.1kHz 单声道 m4a（约 2-5MB），用于上传 Space 做 Demucs 分离。
 */
export async function extractAudioForUpload(
  inputUri: string,
  jobId: string,
): Promise<ProcessResult> {
  const input = stripFileScheme(inputUri);
  const dir = await ensureDir('upload');
  const outPath = `${dir}/${jobId}_upload.m4a`;

  const args = [
    '-y',
    '-i', input,
    '-vn',
    '-ac', '1',
    '-ar', '44100',
    '-c:a', 'aac',
    '-b:a', '128k',
    outPath,
  ];

  const res = await runFFmpeg(args);
  const ok = res.success && (await RNFS.exists(outPath));
  return {
    outputPath: `file://${outPath}`,
    success: ok,
    error: ok ? null : res.output.slice(-400),
  };
}

/**
 * 下载分离后的轨到本地。
 */
export async function downloadStem(
  url: string,
  jobId: string,
  stemName: 'vocals' | 'accompaniment',
): Promise<string> {
  const dir = await ensureDir(`job_${jobId}`);
  const outPath = `${dir}/${stemName}.wav`;
  const result = await RNFS.downloadFile({ fromUrl: url, toFile: outPath }).promise;
  if (result.statusCode >= 200 && result.statusCode < 300) {
    return `file://${outPath}`;
  }
  throw new Error(`Failed to download ${stemName}: HTTP ${result.statusCode}`);
}

function buildMuteFilter(ranges: TimeRange[]): string {
  if (ranges.length === 0) return 'anull';
  return ranges
    .map((r) => {
      const start = (r.startMs / 1000).toFixed(3);
      const end = (r.endMs / 1000).toFixed(3);
      return `volume=0:enable='between(t,${start},${end})'`;
    })
    .join(',');
}

export interface FinalMixOptions {
  vocalsUri: string;
  accompanimentUri: string;
  jobId: string;
  narrationRanges: TimeRange[];
  breathRanges: TimeRange[];
}

/**
 * 本地最终处理：
 * 1. 人声轨：旁白段 + 吸气段静音
 * 2. 人声轨：混响 aecho
 * 3. 人声 + 伴奏 amix
 * 4. 降噪 afftdn + 压缩 acompressor
 * 5. 响度统一 loudnorm -16 LUFS / -1.5 dBTP
 * 6. 导出 final.m4a (AAC 256k)
 */
export async function finalMixLocally(opts: FinalMixOptions): Promise<ProcessResult> {
  const vocals = stripFileScheme(opts.vocalsUri);
  const acc = stripFileScheme(opts.accompanimentUri);
  const dir = await ensureDir(`job_${opts.jobId}`);
  const outputPath = `${dir}/final_${Date.now()}.m4a`;

  const allRanges = [...opts.narrationRanges, ...opts.breathRanges];
  const muteFilter = buildMuteFilter(allRanges);
  const vocalChain = `${muteFilter},aecho=0.8:0.88:60:0.35`;

  const mixChain =
    `[0:a]${vocalChain}[v];` +
    `[v][1:a]amix=inputs=2:duration=longest:normalize=0[mixed];` +
    `[mixed]afftdn=nf=-25,acompressor=threshold=0.05:ratio=3:attack=10:release=150,` +
    `loudnorm=I=-16:TP=-1.5:LRA=11[out]`;

  const args = [
    '-y',
    '-i', vocals,
    '-i', acc,
    '-filter_complex', mixChain,
    '-map', '[out]',
    '-c:a', 'aac',
    '-b:a', '256k',
    outputPath,
  ];

  const res = await runFFmpeg(args);
  const ok = res.success && (await RNFS.exists(outputPath));
  return {
    outputPath: `file://${outputPath}`,
    success: ok,
    error: ok ? null : res.output.slice(-400),
  };
}

/**
 * 哄睡读文模式：单轨本地处理（降噪+压缩+轻混响+响度统一）。
 */
export async function processVoiceLocally(
  inputUri: string,
  jobId: string,
): Promise<ProcessResult> {
  const input = stripFileScheme(inputUri);
  const dir = await ensureDir(`job_${jobId}`);
  const outputPath = `${dir}/voice_final_${Date.now()}.m4a`;

  const filter =
    'highpass=f=80,afftdn=nf=-25,' +
    'acompressor=threshold=0.05:ratio=3:attack=10:release=150,' +
    'aecho=0.8:0.88:50:0.25,' +
    'loudnorm=I=-16:TP=-1.5:LRA=11';

  const args = [
    '-y',
    '-i', input,
    '-vn',
    '-af', filter,
    '-c:a', 'aac',
    '-b:a', '192k',
    outputPath,
  ];

  const res = await runFFmpeg(args);
  const ok = res.success && (await RNFS.exists(outputPath));
  return {
    outputPath: `file://${outputPath}`,
    success: ok,
    error: ok ? null : res.output.slice(-400),
  };
}

export function cleanupJobDir(jobId: string): void {
  const dir = `${RNFS.DocumentDirectoryPath}/job_${jobId}`;
  RNFS.exists(dir)
    .then((exists) => {
      if (exists) {
        RNFS.unlink(dir).catch(() => {});
      }
    })
    .catch(() => {});
}
