import * as esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const publicDir = path.join(rootDir, 'public');
const distDir = path.join(rootDir, 'dist');
const isWatch = process.argv.includes('--watch');

/**
 * Generates a crisp minimal PNG icon (blue rounded badge with white magnifier/funnel glyph)
 * using built-in node:zlib so no external image libraries are needed.
 */
function createIconPng(size) {
  const width = size;
  const height = size;
  const rawData = Buffer.alloc(height * (1 + width * 4));

  const cx = width * 0.44;
  const cy = height * 0.44;
  const outerR = width * 0.24;
  const innerR = width * 0.15;
  const cornerR = width * 0.22;

  for (let y = 0; y < height; y++) {
    const rowOffset = y * (1 + width * 4);
    rawData[rowOffset] = 0; // PNG filter type 0 (None)

    for (let x = 0; x < width; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Rounded rectangle mask
      const dxRect = Math.max(cornerR - x, 0, x - (width - 1 - cornerR));
      const dyRect = Math.max(cornerR - y, 0, y - (height - 1 - cornerR));
      const distRect = Math.hypot(dxRect, dyRect);
      if (distRect > cornerR + 0.5) {
        rawData[pxOffset + 3] = 0;
        continue;
      }

      // Magnifying glass ring + handle
      const distCenter = Math.hypot(x - cx, y - cy);
      const onRing = distCenter <= outerR && distCenter >= innerR;

      // Diagonal handle from bottom-right of ring
      const hx = x - cx;
      const hy = y - cy;
      const proj = (hx + hy) / Math.SQRT2;
      const perp = Math.abs(hx - hy) / Math.SQRT2;
      const onHandle = proj >= innerR * 0.85 && proj <= outerR * 1.65 && perp <= width * 0.055;

      const isGlyph = onRing || onHandle;

      // Background: Google/Gmail blue (#0B57D0), Glyph: White
      rawData[pxOffset] = isGlyph ? 255 : 11;
      rawData[pxOffset + 1] = isGlyph ? 255 : 87;
      rawData[pxOffset + 2] = isGlyph ? 255 : 208;
      rawData[pxOffset + 3] = 255;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(rawData);

  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);

  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function copyStaticAssets() {
  fs.mkdirSync(path.join(distDir, 'icons'), { recursive: true });
  fs.copyFileSync(path.join(publicDir, 'manifest.json'), path.join(distDir, 'manifest.json'));
  fs.copyFileSync(path.join(publicDir, 'popup.html'), path.join(distDir, 'popup.html'));

  for (const size of [16, 48, 128]) {
    fs.writeFileSync(path.join(distDir, 'icons', `icon${size}.png`), createIconPng(size));
  }
}

async function main() {
  fs.rmSync(distDir, { recursive: true, force: true });
  copyStaticAssets();

  const buildOptions = {
    entryPoints: [
      path.join(rootDir, 'src', 'contentScript.ts'),
      path.join(rootDir, 'src', 'popup.ts'),
    ],
    bundle: true,
    outdir: distDir,
    format: 'iife',
    target: ['chrome114'],
    sourcemap: false,
    logLevel: 'info',
  };

  if (isWatch) {
    const ctx = await esbuild.context(buildOptions);
    await ctx.watch();
    console.log('Watching for changes...');
  } else {
    await esbuild.build(buildOptions);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
