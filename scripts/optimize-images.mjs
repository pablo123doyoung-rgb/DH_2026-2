// Generates lightweight WebP copies next to the original JPG/PNG art.
// Originals are kept so the offline single-file build and source art stay intact.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dirs = ['public/assets/painted', 'public/assets/lotus-pieces'];
const MAX_WIDTH = 1920;

let before = 0;
let after = 0;
for (const dir of dirs) {
  const abs = path.join(root, dir);
  for (const file of fs.readdirSync(abs)) {
    if (!/\.(jpe?g|png)$/i.test(file)) continue;
    const src = path.join(abs, file);
    const out = src.replace(/\.(jpe?g|png)$/i, '.webp');
    const isPng = /\.png$/i.test(file);
    await sharp(src)
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .webp(isPng ? { quality: 86, alphaQuality: 90, effort: 5 } : { quality: 80, effort: 5 })
      .toFile(out);
    const a = fs.statSync(src).size;
    const b = fs.statSync(out).size;
    before += a;
    after += b;
    console.log(`${path.join(dir, file)}  ${(a / 1024).toFixed(0)}KB -> ${(b / 1024).toFixed(0)}KB`);
  }
}
console.log(`total ${(before / 1048576).toFixed(2)}MB -> ${(after / 1048576).toFixed(2)}MB`);
