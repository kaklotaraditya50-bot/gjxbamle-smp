/*
 * Generates lightweight WebP derivatives of the existing artwork.
 * Source images are never modified or replaced.
 *
 * Usage: npm run optimize:images
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'public', 'img');
const OUT = path.join(SRC, 'opt');

const ICONS = [
  'cobblestone.png',
  'bedwars-icon.webp',
  'diamond-sword.png',
  'grass-block.png',
  'lifesteal-icon.png',
  'mace.png',
  'name-tag.png',
  'oak-log.png',
  'tnt.png',
  'white-wool.png',
];

const BANNERS = [
  'bedwars-logo.png',
  'color-blocks-logo.png',
  'duels-logo.png',
  'hide-and-seek-banner.png',
  'murder-mystery-logo.png',
  'skywars-icon.jpg',
  'tntrun-logo.png',
  'tnttag-logo.png',
];

async function ensureDir(dir) {
  await fs.promises.mkdir(dir, { recursive: true });
}

async function writeIcon(file) {
  const source = path.join(SRC, 'games', file);
  const base = path.parse(file).name.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  await sharp(source)
    .resize({ width: 160, height: 160, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86, alphaQuality: 90 })
    .toFile(path.join(OUT, `${base}-160.webp`));
}

async function writeBanner(file) {
  const source = path.join(SRC, 'games', file);
  const base = path.parse(file).name.replace(/[^a-z0-9-]/gi, '-').toLowerCase();
  for (const width of [640, 1080]) {
    await sharp(source)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: width === 640 ? 84 : 82, alphaQuality: 90, effort: 5 })
      .toFile(path.join(OUT, `${base}-${width}.webp`));
  }
}

async function writePoster() {
  await sharp(path.join(SRC, 'logo.jpeg'))
    .resize({ width: 1400, withoutEnlargement: true })
    .webp({ quality: 82 })
    .toFile(path.join(OUT, 'logo-1400.webp'));
}

(async () => {
  await ensureDir(OUT);
  await Promise.all(ICONS.map(writeIcon));
  for (const file of BANNERS) await writeBanner(file);
  await writePoster();

  const files = await fs.promises.readdir(OUT);
  let total = 0;
  for (const file of files) total += (await fs.promises.stat(path.join(OUT, file))).size;
  console.log(`Optimised ${files.length} images into public/img/opt (${(total / 1024 / 1024).toFixed(2)} MB total).`);
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
