import * as path from 'path';
import * as fs from 'fs';
import { execFile } from 'child_process';
import sharp from 'sharp';

/**
 * 视频壁纸缩略图生成器
 * 使用 ffmpeg 提取视频帧，sharp 缩放到缩略图尺寸
 */

const THUMB_WIDTH = 320;
const THUMB_HEIGHT = 180;

/** 获取 ffmpeg 可执行文件路径 */
function getFfmpegPath(): string {
  try {
    const ffmpeg = require('@ffmpeg-installer/ffmpeg');
    return ffmpeg.path;
  } catch {
    return 'ffmpeg';
  }
}

/** 获取 ffprobe 可执行文件路径（仅认 ffmpeg 同目录的 ffprobe，没有则返回 null） */
function getFfprobePath(): string | null {
  try {
    const ffmpegPath = getFfmpegPath();
    const dir = path.dirname(ffmpegPath);
    const probeName = process.platform === 'win32' ? 'ffprobe.exe' : 'ffprobe';
    const probePath = path.join(dir, probeName);
    return fs.existsSync(probePath) ? probePath : null;
  } catch {
    return null;
  }
}

/** 支持的 Chromium 可播放视频格式 */
const CHROMIUM_VIDEO_EXTS = ['.mp4', '.webm'];
/** 所有可导入的视频格式 */
const ALL_VIDEO_EXTS = ['.mp4', '.webm', '.avi', '.mov', '.mkv'];

export function isVideoFile(filePath: string): boolean {
  return ALL_VIDEO_EXTS.includes(path.extname(filePath).toLowerCase());
}

export function isChromiumPlayable(filePath: string): boolean {
  return CHROMIUM_VIDEO_EXTS.includes(path.extname(filePath).toLowerCase());
}

/**
 * 获取视频时长和分辨率
 * 优先用 ffprobe（若与 ffmpeg 同目录存在）；没有就用 ffmpeg 自身读元信息，
 * 免得为了十几 KB 的字段再塞一个几十 MB 的二进制进安装包。
 */
export async function getVideoInfo(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
} | null> {
  const viaProbe = await getVideoInfoByProbe(videoPath);
  if (viaProbe) return viaProbe;
  return getVideoInfoByFfmpeg(videoPath);
}

/** ffprobe 路线（打包环境没有 ffprobe，会走下面的 ffmpeg 路线） */
function getVideoInfoByProbe(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
} | null> {
  const ffprobe = getFfprobePath();
  if (!ffprobe) return Promise.resolve(null);

  return new Promise((resolve) => {
    execFile(ffprobe, [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      videoPath,
    ], { timeout: 15000 }, (err, stdout) => {
      if (err) {
        console.error('[VideoThumbnail] ffprobe failed:', err.message);
        resolve(null);
        return;
      }
      try {
        const data = JSON.parse(stdout);
        const videoStream = (data.streams || []).find(
          (s: Record<string, unknown>) => s.codec_type === 'video'
        );
        const duration = parseFloat(data.format?.duration) || 0;
        const width = videoStream?.width || 0;
        const height = videoStream?.height || 0;
        resolve({ duration: Math.round(duration), width, height });
      } catch {
        resolve(null);
      }
    });
  });
}

/** ffmpeg 路线：`ffmpeg -i` 的 stderr 里就有 Duration 和视频流尺寸 */
function getVideoInfoByFfmpeg(videoPath: string): Promise<{
  duration: number;
  width: number;
  height: number;
} | null> {
  const ffmpeg = getFfmpegPath();

  return new Promise((resolve) => {
    execFile(ffmpeg, ['-hide_banner', '-i', videoPath], { timeout: 20000 }, (_err, _stdout, stderr) => {
      const text = String(stderr || '');
      // Duration: 00:00:05.18
      const durMatch = text.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      // Stream #0:0: Video: h264 ..., 1280x720 [SAR 1:1 DAR 16:9]
      let width = 0;
      let height = 0;
      for (const line of text.split(/\r?\n/)) {
        if (!line.includes('Video:')) continue;
        const sizeMatch = line.match(/(\d{2,5})x(\d{2,5})/);
        if (sizeMatch) {
          width = parseInt(sizeMatch[1], 10);
          height = parseInt(sizeMatch[2], 10);
          break;
        }
      }

      if (!durMatch || !width || !height) {
        console.error('[VideoThumbnail] ffmpeg metadata parse failed');
        resolve(null);
        return;
      }

      const seconds = Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3]);
      resolve({ duration: Math.round(seconds), width, height });
    });
  });
}

/**
 * 生成视频壁纸缩略图
 * 提取第 1 秒（或 10% 处）的帧，缩放到 320x180 保存为 JPEG
 *
 * @param videoPath 视频文件路径
 * @param thumbnailDir 缩略图保存目录
 * @param wallpaperId 壁纸 ID（用于文件名）
 * @returns 缩略图文件路径，失败返回 null
 */
export async function generateVideoThumbnail(
  videoPath: string,
  thumbnailDir: string,
  wallpaperId: string
): Promise<string | null> {
  const ffmpeg = getFfmpegPath();

  // 在 1 秒处截取帧（短视频在 0.5s）
  const timestamp = '00:00:01';
  const tmpPng = path.join(thumbnailDir, `tmp_video_${wallpaperId}.png`);
  const thumbPath = path.join(thumbnailDir, `html_${wallpaperId}_thumb.jpg`);

  return new Promise((resolve) => {
    execFile(ffmpeg, [
      '-ss', timestamp,
      '-i', videoPath,
      '-vframes', '1',
      '-q:v', '2',
      '-y',
      tmpPng,
    ], { timeout: 30000 }, async (err) => {
      if (err) {
        console.error('[VideoThumbnail] ffmpeg frame extraction failed:', err.message);
        resolve(null);
        return;
      }

      try {
        await sharp(tmpPng)
          .resize(THUMB_WIDTH, THUMB_HEIGHT, { fit: 'cover', position: 'center' })
          .jpeg({ quality: 85 })
          .toFile(thumbPath);

        // 清理临时 PNG
        if (fs.existsSync(tmpPng)) fs.unlinkSync(tmpPng);

        resolve(thumbPath);
      } catch (sharpErr) {
        console.error('[VideoThumbnail] sharp resize failed:', sharpErr);
        resolve(null);
      }
    });
  });
}
