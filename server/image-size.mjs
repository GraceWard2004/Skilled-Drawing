// The width and height of a picture, read from the first bytes of its file. No libraries.
//
// Understands JPEG, PNG, WebP and GIF. For a JPEG that a camera or phone stored sideways (EXIF orientation 5 to 8)
// the two numbers are swapped, so they describe the picture as a browser shows it.

/** @returns {{width:number,height:number,type:'jpeg'|'png'|'webp'|'gif'}|null} null when the bytes are not a picture this reads, or not enough of them were given. */
export function imageSize(bytes) {
  if (!bytes || bytes.length < 12) return null;
  if (bytes[0] === 0x89 && bytes.toString('latin1', 1, 4) === 'PNG') return png(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpeg(bytes);
  if (bytes.toString('latin1', 0, 3) === 'GIF') return gif(bytes);
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return webp(bytes);
  return null;
}

const sized = (width, height, type) => (width > 0 && height > 0 ? { width, height, type } : null);

function png(b) {
  if (b.length < 24 || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return sized(b.readUInt32BE(16), b.readUInt32BE(20), 'png');
}

function gif(b) {
  return sized(b.readUInt16LE(6), b.readUInt16LE(8), 'gif');
}

function webp(b) {
  if (b.length < 30) return null;
  const kind = b.toString('latin1', 12, 16);
  // Lossy: a 10-byte frame header after the chunk header; 14 bits each for width and height.
  if (kind === 'VP8 ') return sized(b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff, 'webp');
  // Lossless: one signature byte, then 14 bits of width minus one and 14 bits of height minus one.
  if (kind === 'VP8L') {
    const bits = b.readUInt32LE(21);
    return sized((bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1, 'webp');
  }
  // Extended: the canvas size, each as 24 bits minus one.
  if (kind === 'VP8X') return sized(b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1, 'webp');
  return null;
}

function jpeg(b) {
  let at = 2, turned = false;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff) { at++; continue; }          // padding or stray bytes between segments
    const marker = b[at + 1];
    if (marker === 0xff) { at++; continue; }
    if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { at += 2; continue; } // no length
    if (marker === 0xd9 || marker === 0xda) return null; // the picture data began before any size was found
    const length = b.readUInt16BE(at + 2);
    if (length < 2) return null;
    // EXIF: an orientation of 5 to 8 means the picture is shown turned a quarter.
    if (marker === 0xe1 && at + 4 + length <= b.length + 2) {
      const o = exifOrientation(b, at + 4, Math.min(b.length, at + 2 + length));
      if (o >= 5 && o <= 8) turned = true;
    }
    // Start of frame: every C0–CF except the tables C4, C8 and CC.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (at + 9 > b.length) return null;
      const height = b.readUInt16BE(at + 5), width = b.readUInt16BE(at + 7);
      return turned ? sized(height, width, 'jpeg') : sized(width, height, 'jpeg');
    }
    at += 2 + length;
  }
  return null;
}

function exifOrientation(b, start, end) {
  if (end - start < 14 || b.toString('latin1', start, start + 4) !== 'Exif') return 0;
  const tiff = start + 6, little = b.toString('latin1', tiff, tiff + 2) === 'II';
  const u16 = at => (at + 2 <= end ? (little ? b.readUInt16LE(at) : b.readUInt16BE(at)) : 0);
  const u32 = at => (at + 4 <= end ? (little ? b.readUInt32LE(at) : b.readUInt32BE(at)) : 0);
  const dir = tiff + u32(tiff + 4), count = u16(dir);
  for (let i = 0; i < count && i < 64; i++) {
    const entry = dir + 2 + i * 12;
    if (entry + 12 > end) break;
    if (u16(entry) === 0x0112) return u16(entry + 8);
  }
  return 0;
}
