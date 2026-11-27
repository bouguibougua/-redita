'use strict';
// Étoile du destin : rend le cristal dans Blender puis assemble la rotation en une planche WebP
// (6 × 6 images, de 0° à 175°, en niveaux de gris ; le jeu teinte chaque image avec la couleur de la rareté).
// v3 : étoile de métal brossé du logo, quatre branches identiques et éclairage symétrique (taille « logo »).
// Usage : npm run assets:etoile   (ajouter --encode-only pour réassembler sans relancer Blender)
const fs = require('node:fs'), path = require('node:path');
const { spawn } = require('node:child_process');
const { startBrowser } = require('./export-menu-gif');
const root = path.resolve(__dirname, '..');
const frames = 36, columns = 6, size = 448;
const output = path.join(root, 'assets/generated/etoile-cristal-v3.webp');

async function run() {
  if (!process.argv.includes('--encode-only')) await new Promise((resolve, reject) => {
    const child = spawn(process.env.EREDITA_BLENDER || '/Applications/Blender.app/Contents/MacOS/Blender',
      ['--background', '--factory-startup', '--python-exit-code', '1', '--python', 'eredita3D/scripts/create_star_crystal.py', '--',
        '--frames', String(frames), '--size', String(size), '--taille', 'logo'], { cwd: root, stdio: 'inherit' });
    child.once('error', reject); child.once('exit', code => code === 0 ? resolve() : reject(new Error(`Blender : ${code}`)));
  });
  const sources = Array.from({ length: frames }, (_, index) => {
    const file = path.join(root, `eredita3D/previews/etoile-cristal/image_${String(index).padStart(3, '0')}.png`);
    return 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
  });
  const browser = await startBrowser();
  try {
    const result = await browser.page.evaluate(`(async () => {
      const sources = ${JSON.stringify(sources)}, columns = ${columns}, size = ${size};
      const canvas = document.createElement('canvas');
      canvas.width = columns * size; canvas.height = Math.ceil(sources.length / columns) * size;
      const ctx = canvas.getContext('2d');
      for (let index = 0; index < sources.length; index += 1) {
        const image = new Image(); image.src = sources[index]; await image.decode();
        if (image.width !== size || image.height !== size) throw new Error('Image ' + index + ' : ' + image.width + ' × ' + image.height);
        ctx.drawImage(image, (index % columns) * size, Math.floor(index / columns) * size);
      }
      if (ctx.getImageData(0, 0, 1, 1).data[3] !== 0) throw new Error('Fond de la planche non transparent');
      return canvas.toDataURL('image/webp', .9);
    })()`);
    if (!result.startsWith('data:image/webp;base64,')) throw new Error('Export WebP impossible');
    fs.writeFileSync(output, Buffer.from(result.split(',')[1], 'base64'));
    console.log(`Cristal de l’Étoile du destin : ${frames} images, planche ${columns * size} px, ${fs.statSync(output).size} octets.`);
  } finally { await browser.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
