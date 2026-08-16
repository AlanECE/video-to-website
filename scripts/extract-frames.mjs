#!/usr/bin/env node
/**
 * extract-frames.mjs — découpe une ou plusieurs vidéos en séquences d'images
 * (WebP) prêtes pour le scrub canvas, génère les clips mobiles et le manifest.
 *
 * Usage :
 *   node scripts/extract-frames.mjs <video1> [video2 ...] [options]
 *
 * Options :
 *   --out=<dir>       dossier du site (défaut : dossier courant)
 *   --width=<px>      largeur des images (défaut : 1600, max 1920)
 *   --frames=<n>      nombre d'images visées PAR vidéo (défaut : 150, 60→300)
 *   --quality=<q>     qualité WebP 0-100 (défaut : 80)
 *   --names=a,b,c     noms des actes (défaut : nom du fichier vidéo)
 *   --no-mobile       ne pas générer les clips mobiles (assets/video/<acte>-m.mp4)
 *   --dry             affiche le plan sans rien écrire
 *
 * Produit :
 *   <out>/frames/<acte>/frame_0001.webp …
 *   <out>/assets/video/<acte>-m.mp4        (clip 720p muet pour mobile)
 *   <out>/js/manifest.js                   (window.SITE_MANIFEST = { acts:[…] })
 *
 * Exemple :
 *   node scripts/extract-frames.mjs hero.mp4 orbit.mp4 --names=hero,orbit --out=./site
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';

const args = process.argv.slice(2);
const opts = { out: '.', width: 1600, frames: 150, quality: 80, names: null, mobile: true, dry: false };
const videos = [];
for (const a of args) {
  if (a.startsWith('--out=')) opts.out = a.slice(6);
  else if (a.startsWith('--width=')) opts.width = Math.min(1920, parseInt(a.slice(8), 10));
  else if (a.startsWith('--frames=')) opts.frames = Math.max(60, Math.min(300, parseInt(a.slice(9), 10)));
  else if (a.startsWith('--quality=')) opts.quality = parseInt(a.slice(10), 10);
  else if (a.startsWith('--names=')) opts.names = a.slice(8).split(',').map((s) => s.trim());
  else if (a === '--no-mobile') opts.mobile = false;
  else if (a === '--dry') opts.dry = true;
  else if (a.startsWith('--')) fail(`Option inconnue : ${a}`);
  else videos.push(a);
}

if (!videos.length) {
  console.log(`Usage : node scripts/extract-frames.mjs <video1> [video2 ...] [--out=dir] [--width=1600] [--frames=150] [--quality=80] [--names=a,b] [--no-mobile] [--dry]`);
  process.exit(1);
}

// ── 1. ffmpeg / ffprobe présents ? ────────────────────────────────────────────
for (const bin of ['ffmpeg', 'ffprobe']) {
  const r = spawnSync(bin, ['-version'], { encoding: 'utf8' });
  if (r.error || r.status !== 0) {
    console.error(`✖ ${bin} introuvable dans le PATH.\n`);
    console.error(`  Installe FFmpeg puis relance :`);
    console.error(`    Windows : winget install Gyan.FFmpeg     (ou choco install ffmpeg)`);
    console.error(`    macOS   : brew install ffmpeg`);
    console.error(`    Linux   : sudo apt install ffmpeg`);
    process.exit(2);
  }
}
const hasWebp = spawnSync('ffmpeg', ['-hide_banner', '-encoders'], { encoding: 'utf8' }).stdout.includes('libwebp');
if (!hasWebp) fail('Ton ffmpeg est compilé sans libwebp. Installe une build complète (gyan.dev "full" sur Windows, brew sur macOS).');

// ── 2. analyse de chaque vidéo ────────────────────────────────────────────────
const acts = videos.map((v, i) => {
  const path = resolve(v);
  if (!existsSync(path)) fail(`Vidéo introuvable : ${v}`);
  const probe = execFileSync(
    'ffprobe',
    ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,r_frame_rate,nb_frames', '-show_entries', 'format=duration', '-of', 'json', path],
    { encoding: 'utf8' },
  );
  const j = JSON.parse(probe);
  const s = j.streams[0];
  const [n, d] = s.r_frame_rate.split('/').map(Number);
  const srcFps = n / (d || 1);
  const duration = parseFloat(j.format.duration);
  const name = (opts.names && opts.names[i]) || slug(basename(v, extname(v)));

  // règle du skill : 150-300 images par vidéo, jamais plus que la source
  const fps = Math.min(srcFps, opts.frames / duration);
  const expected = Math.round(fps * duration);
  const width = Math.min(opts.width, s.width);
  return { name, path, srcFps, duration, width, height: Math.round((s.height * width) / s.width), fps, expected };
});

// ── 3. plan ───────────────────────────────────────────────────────────────────
const outDir = resolve(opts.out);
console.log(`\nSortie : ${outDir}`);
acts.forEach((a) =>
  console.log(
    `  • ${a.name.padEnd(12)} ${a.duration.toFixed(1)}s @${a.srcFps.toFixed(0)}fps → ${a.expected} images ${a.width}×${a.height} (${a.fps.toFixed(2)} fps)`,
  ),
);
if (opts.dry) process.exit(0);

// ── 4. extraction ─────────────────────────────────────────────────────────────
mkdirSync(join(outDir, 'frames'), { recursive: true });
mkdirSync(join(outDir, 'js'), { recursive: true });
if (opts.mobile) mkdirSync(join(outDir, 'assets', 'video'), { recursive: true });

for (const a of acts) {
  const dir = join(outDir, 'frames', a.name);
  mkdirSync(dir, { recursive: true });
  process.stdout.write(`\n▶ ${a.name} : extraction… `);
  run('ffmpeg', [
    '-y', '-v', 'error', '-i', a.path,
    '-vf', `fps=${a.fps.toFixed(4)},scale=${a.width}:-2:flags=lanczos`,
    '-c:v', 'libwebp', '-quality', String(opts.quality), '-compression_level', '4',
    join(dir, 'frame_%04d.webp'),
  ]);
  a.count = readdirSync(dir).filter((f) => f.endsWith('.webp')).length;
  console.log(`${a.count} images`);
  if (a.count === 0) fail(`Aucune image produite pour ${a.name}`);

  if (opts.mobile) {
    process.stdout.write(`  clip mobile 720p… `);
    const mob = join(outDir, 'assets', 'video', `${a.name}-m.mp4`);
    run('ffmpeg', [
      '-y', '-v', 'error', '-i', a.path, '-an',
      '-vf', 'scale=-2:720:flags=lanczos',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
      mob,
    ]);
    a.video = `assets/video/${a.name}-m.mp4`;
    console.log('ok');
  }
}

// ── 5. manifest : chaque acte reçoit une part du scroll proportionnelle à sa durée ──
const total = acts.reduce((s, a) => s + a.duration, 0);
let cursor = 0;
const manifestActs = acts.map((a) => {
  const share = a.duration / total;
  const entry = {
    id: a.name,
    dir: `frames/${a.name}`,
    ext: 'webp',
    count: a.count,
    width: a.width,
    height: a.height,
    start: round(cursor),
    end: round(cursor + share),
    ...(a.video ? { video: a.video } : {}),
  };
  cursor += share;
  return entry;
});
manifestActs[manifestActs.length - 1].end = 1;

const manifest = `/* Généré par scripts/extract-frames.mjs — ne pas éditer à la main. */\nwindow.SITE_MANIFEST = ${JSON.stringify({ acts: manifestActs }, null, 2)};\n`;
writeFileSync(join(outDir, 'js', 'manifest.js'), manifest);
console.log(`\n✔ js/manifest.js écrit (${manifestActs.length} acte(s), ${manifestActs.reduce((s, a) => s + a.count, 0)} images au total)`);
console.log(`  Ouvre le site avec un serveur HTTP (npx serve .) — jamais en file://`);

// ── helpers ───────────────────────────────────────────────────────────────────
function run(bin, argv) {
  const r = spawnSync(bin, argv, { encoding: 'utf8' });
  if (r.status !== 0) fail(`${bin} a échoué :\n${r.stderr}`);
}
function slug(s) {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'act';
}
function round(x) {
  return Math.round(x * 1000) / 1000;
}
function fail(msg) {
  console.error(`\n✖ ${msg}`);
  process.exit(1);
}
