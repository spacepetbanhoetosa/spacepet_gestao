import sharp from 'sharp';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const iconsDir = path.join(root, 'public', 'icons');
const brandDir = path.join(root, 'public', 'brand');

await fs.mkdir(iconsDir, { recursive: true });
await fs.mkdir(brandDir, { recursive: true });

const [
  logoSrc,
  iconSrc,
  heroSrc,
  taxiSrc,
  emptySrc,
  completeSrc,
] = process.argv.slice(2);

if (logoSrc) {
  await sharp(logoSrc).resize({ width: 640, withoutEnlargement: true }).webp({ quality: 90 }).toFile(path.join(brandDir, 'logo.webp'));
  await sharp(logoSrc).resize({ width: 320, withoutEnlargement: true }).png().toFile(path.join(brandDir, 'logo.png'));
}

if (iconSrc) {
  await sharp(iconSrc).resize(512, 512).png().toFile(path.join(iconsDir, 'icon-512.png'));
  await sharp(iconSrc).resize(512, 512).png().toFile(path.join(iconsDir, 'icon-maskable-512.png'));
  await sharp(iconSrc).resize(192, 192).png().toFile(path.join(iconsDir, 'icon-192.png'));
  await sharp(iconSrc).resize(180, 180).png().toFile(path.join(iconsDir, 'apple-touch-icon.png'));
  await sharp(iconSrc).resize(32, 32).png().toFile(path.join(iconsDir, 'favicon-32.png'));
}

const illustrations = [
  [heroSrc, 'hero-bath.webp', 1280],
  [taxiSrc, 'taxidog-van.webp', 960],
  [emptySrc, 'empty-pug.webp', 640],
  [completeSrc, 'complete-cat.webp', 640],
];

for (const [src, outName, width] of illustrations) {
  if (!src) continue;
  await sharp(src)
    .resize({ width, withoutEnlargement: true })
    .webp({ quality: 86 })
    .toFile(path.join(brandDir, outName));
}

console.log('Brand assets & PWA icons generated successfully.');
