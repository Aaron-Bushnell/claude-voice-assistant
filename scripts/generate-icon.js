/**
 * Generates a minimal 256x256 PNG icon for the app.
 * Creates an orange circle on transparent background (Claude brand colors).
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function createPNG(size) {
  // Create RGBA pixel data
  const pixels = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (dist <= r) {
        // Orange gradient (Claude brand amber)
        const t = dist / r;
        pixels[idx] = 230;                               // R
        pixels[idx + 1] = Math.round(140 - t * 30);      // G
        pixels[idx + 2] = Math.round(60 - t * 20);       // B
        pixels[idx + 3] = 255;                           // A
      } else if (dist <= r + 1) {
        // Anti-aliased edge
        pixels[idx] = 230;
        pixels[idx + 1] = 120;
        pixels[idx + 2] = 50;
        pixels[idx + 3] = Math.round(255 * (r + 1 - dist));
      }
      // else: fully transparent
    }
  }

  // Build PNG
  const chunks = [];

  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);  // width
  ihdr.writeUInt32BE(size, 4);  // height
  ihdr[8] = 8;                   // bit depth
  ihdr[9] = 6;                   // color type (RGBA)
  ihdr[10] = 0;                  // compression
  ihdr[11] = 0;                  // filter
  ihdr[12] = 0;                  // interlace
  chunks.push(createChunk('IHDR', ihdr));

  // IDAT
  // Apply PNG filter (filter byte 0 = None for each row)
  const rawRows = Buffer.alloc(size * (1 + size * 4));
  for (let y = 0; y < size; y++) {
    rawRows[y * (1 + size * 4)] = 0; // filter: None
    pixels.copy(rawRows, y * (1 + size * 4) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const compressed = zlib.deflateSync(rawRows);
  chunks.push(createChunk('IDAT', compressed));

  // IEND
  chunks.push(createChunk('IEND', Buffer.alloc(0)));

  // Assemble
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([signature, ...chunks]);
}

function createChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const typeBuffer = Buffer.from(type, 'ascii');
  const crcData = Buffer.concat([typeBuffer, data]);
  const crc = crc32(crcData);

  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc, 0);

  return Buffer.concat([length, typeBuffer, data, crcBuffer]);
}

// CRC32 implementation
function crc32(data) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let j = 0; j < 8; j++) {
      if (crc & 1) {
        crc = (crc >>> 1) ^ 0xEDB88320;
      } else {
        crc >>>= 1;
      }
    }
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

// Generate icons
const assetsDir = path.join(__dirname, '..', 'assets');
if (!fs.existsSync(assetsDir)) {
  fs.mkdirSync(assetsDir, { recursive: true });
}

// 256x256 PNG icon (can be used as .ico source by electron-builder)
const png256 = createPNG(256);
fs.writeFileSync(path.join(assetsDir, 'icon.png'), png256);
console.log('256x256 icon.png created');

// 32x32 for tray
const png32 = createPNG(32);
fs.writeFileSync(path.join(assetsDir, 'tray-icon.png'), png32);
console.log('32x32 tray-icon.png created');
