'use strict';
// Allègement des grandes images (29 novembre 2026) : PNG → WebP, avec contrôle de qualité pixel à pixel (PSNR).
// Les chemins (Config, index.html, CSS) pointent vers les .webp ; rapport : eredita3D/logs/images-optimisation.json ;
// les PNG d’origine restent dans l’historique git.
// Usage : node scripts/optimize-images.js [--dry]
const fs = require('node:fs'), path = require('node:path');
const { startBrowser } = require('./export-menu-gif');
const root = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry');
// [source, qualité, largeur maximale (facultative)]
const IMAGES = [
  ['assets/menu-360.png', .9],
  ['assets/eredita-logo.png', .92],
  ['assets/panorama-360.png', .9],
  ['assets/vr-stone-floor.png', .88],
  ['assets/mythology/mauvais-presage.png', .9, 320],
  ['assets/shop/background.png', .9],
  ['assets/shop/art-master.png', .9],
  ['assets/shop/merchandise.png', .92]
];

(async () => {
  const browser = await startBrowser(), report = [];
  try {
    for (const [source, quality, maxWidth] of IMAGES) {
      const file = path.join(root, source), input = fs.readFileSync(file);
      const result = await browser.page.evaluate(`(async () => {
        const bytes = Uint8Array.from(atob(${JSON.stringify(input.toString('base64'))}), c => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const ratio = ${maxWidth || 0} && bitmap.width > ${maxWidth || 0} ? ${maxWidth || 0} / bitmap.width : 1;
        const width = Math.round(bitmap.width * ratio), height = Math.round(bitmap.height * ratio);
        const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bitmap, 0, 0, width, height);
        const blob = await canvas.convertToBlob({ type: 'image/webp', quality: ${quality} });
        const decoded = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        const check = new OffscreenCanvas(width, height), cctx = check.getContext('2d', { willReadFrequently: true }); cctx.drawImage(decoded, 0, 0);
        const a = ctx.getImageData(0, 0, width, height).data, b = cctx.getImageData(0, 0, width, height).data;
        let sum = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; sum += d * d; }
        const mse = sum / a.length, out = new Uint8Array(await blob.arrayBuffer()); let binary = '';
        for (let i = 0; i < out.length; i += 0x8000) binary += String.fromCharCode(...out.subarray(i, i + 0x8000));
        return { type: blob.type, width, height, source: [bitmap.width, bitmap.height], psnr: mse === 0 ? 99 : Math.round(100 * Math.log10(65025 / mse)) / 10, data: btoa(binary) };
      })()`);
      if (result.type !== 'image/webp') throw new Error(`${source} : WebP indisponible`);
      const output = Buffer.from(result.data, 'base64'), target = source.replace(/\.png$/, '.webp');
      if (!dry) fs.writeFileSync(path.join(root, target), output);
      report.push({ source, target, before: input.length, after: output.length, size: [result.width, result.height], from: result.source, psnr: result.psnr });
      console.log(`${(input.length / 1048576).toFixed(2).padStart(5)} → ${(output.length / 1048576).toFixed(2).padStart(5)} Mo  ${target}  ${result.width}×${result.height}  PSNR ${result.psnr} dB`);
    }
    if (!dry) fs.writeFileSync(path.join(root, 'eredita3D/logs/images-optimisation.json'), JSON.stringify({ date: new Date().toISOString(), images: report }, null, 2) + '\n');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
