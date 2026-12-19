// 一次性压缩主题背景：压到 1600x900、mozjpeg q72；偏亮的两张再压一点亮度。
// 用法：node scripts/compress-themes.mjs
import sharp from 'sharp';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dir = path.join(root, 'src', 'renderer', 'themes', 'assets');

// 每张的亮度微调（1 = 不动）
const brightness = {
  'paper.jpg': 0.82,
  'sea.jpg': 0.92,
  'sand.jpg': 0.95,
  'pine.jpg': 1,
  'rock.jpg': 1,
};

const files = await readdir(dir);
for (const f of files.filter((x) => /\.(jpe?g|png)$/i.test(x))) {
  const src = path.join(dir, f);
  const tmp = src + '.tmp';
  let pipeline = sharp(src).resize(1600, 900, { fit: 'cover', position: 'center' });
  const b = brightness[f] ?? 1;
  if (b !== 1) pipeline = pipeline.modulate({ brightness: b });
  await pipeline
    .jpeg({ quality: 72, mozjpeg: true, progressive: true, chromaSubsampling: '4:2:0' })
    .toFile(tmp);
  await stat(tmp);
  await (await import('node:fs/promises')).rename(tmp, src);
  const s = (await stat(src)).length;
  console.log(`${f}  ${(s / 1024).toFixed(0)} KB`);
}
