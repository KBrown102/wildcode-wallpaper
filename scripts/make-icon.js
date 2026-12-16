/**
 * 从 build/ 里的源图生成 build/icon.ico（多尺寸）。
 *
 *   node scripts/make-icon.js
 *
 * 源图两张：
 *   build/icon.png        1024×1024，完整版（两张叠卡），用于 48 及以上的尺寸
 *   build/icon-simple.png 1024×1024，简化版（单卡、描边加粗），用于 16/24/32
 *
 * 分层的原因：叠卡在 32px 以下会糊成一块浅色，简化版能撑到 16px。
 * 简化版缺失时全部退回完整版。换图标改这两张源图后重跑本脚本。
 * electron-builder 打包读 build/icon.ico，改完图标必须重新生成 ico。
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const OUT_DIR = path.join(__dirname, '..', 'build');
const SRC = path.join(OUT_DIR, 'icon.png');
const SRC_SIMPLE = path.join(OUT_DIR, 'icon-simple.png');
const ICO = path.join(OUT_DIR, 'icon.ico');
const SIZES = [16, 24, 32, 48, 64, 128, 256];
const SIMPLE_MAX = 32; // 这个尺寸及以下用简化版

/** 把多张 PNG 打包成 ico（Vista+ 支持内嵌 PNG，不必用 BMP 老格式） */
function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  let offset = 6 + entries.length * 16;
  const dir = entries.map(({ size, buf }) => {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0); // 宽（256 记为 0）
    e.writeUInt8(size >= 256 ? 0 : size, 1); // 高
    e.writeUInt8(0, 2); // 调色板数
    e.writeUInt8(0, 3); // reserved
    e.writeUInt16LE(1, 4); // color planes
    e.writeUInt16LE(32, 6); // bits per pixel
    e.writeUInt32LE(buf.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += buf.length;
    return e;
  });

  return Buffer.concat([header, ...dir, ...entries.map((e) => e.buf)]);
}

(async () => {
  if (!fs.existsSync(SRC)) {
    console.error('缺少 build/icon.png（需要 1024×1024 PNG）');
    process.exit(1);
  }

  const meta = await sharp(SRC).metadata();
  if (meta.width !== meta.height) {
    console.error(`icon.png 不是正方形：${meta.width}×${meta.height}`);
    process.exit(1);
  }

  const hasSimple = fs.existsSync(SRC_SIMPLE);
  if (!hasSimple) console.warn('没有 build/icon-simple.png，全部尺寸用完整版');

  const entries = [];
  for (const size of SIZES) {
    const src = hasSimple && size <= SIMPLE_MAX ? SRC_SIMPLE : SRC;
    const buf = await sharp(src).resize(size, size, { fit: 'contain' }).png().toBuffer();
    entries.push({ size, buf });
  }

  const ico = buildIco(entries);
  fs.writeFileSync(ICO, ico);
  const simpleNote = hasSimple ? `（≤${SIMPLE_MAX} 用简化版）` : '';
  console.log(`已写出 build/icon.ico：${SIZES.join('/')}，${(ico.length / 1024).toFixed(1)}KB${simpleNote}`);
})();
