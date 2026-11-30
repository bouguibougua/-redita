'use strict';
// Allègement des modèles 3D (29 novembre 2026) : les textures JPEG/PNG embarquées dans les GLB servis sont
// réencodées en WebP (extension glTF EXT_texture_webp), sans changer leurs dimensions ni la géométrie,
// les animations, les squelettes ou les données des nœuds. Une texture n’est remplacée que si le WebP est
// nettement plus léger. Chaque fichier est relu par le GLTFLoader du jeu avant d’être écrit.
//
// Usage : node scripts/optimize-glb-textures.js [--dry] [fichier.glb …]   (par défaut : assets/models/**/*.glb)
// Rapport : eredita3D/logs/assets-optimisation.json. Les originaux restent dans l’historique git.
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser } = require('./export-menu-gif');
const root = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry');
const QUALITY = { color: .86, data: .92, normal: .95 }; // couleur ; rugosité/occlusion ; relief
const MIN_GAIN = .05; // au moins 5 % plus léger, sinon on garde l’original
const MIN_PSNR = 32;  // écart pixel à pixel (dB) : en dessous, la différence pourrait se voir, on garde l’original

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.glb') ? [full] : [];
  });
}
function readGlb(buffer) {
  if (buffer.readUInt32LE(0) !== 0x46546C67 || buffer.readUInt32LE(4) !== 2) throw new Error('GLB 2.0 attendu');
  const jsonLength = buffer.readUInt32LE(12);
  if (buffer.readUInt32LE(16) !== 0x4E4F534A) throw new Error('Bloc JSON absent');
  const json = JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8'));
  const binHeader = 20 + jsonLength;
  const bin = binHeader < buffer.length ? buffer.subarray(binHeader + 8, binHeader + 8 + buffer.readUInt32LE(binHeader)) : Buffer.alloc(0);
  return { json, bin };
}
function writeGlb(json, views) {
  // Nouveau bloc binaire : chaque bufferView recopiée dans l’ordre, alignée sur 4 octets.
  const parts = []; let offset = 0;
  json.bufferViews.forEach((view, index) => {
    const data = views[index];
    view.byteOffset = offset; view.byteLength = data.length; view.buffer = 0;
    parts.push(data); offset += data.length;
    const pad = (4 - offset % 4) % 4; if (pad) { parts.push(Buffer.alloc(pad)); offset += pad; }
  });
  const bin = Buffer.concat(parts);
  json.buffers = [{ byteLength: bin.length }];
  let text = Buffer.from(JSON.stringify(json), 'utf8');
  if (text.length % 4) text = Buffer.concat([text, Buffer.alloc(4 - text.length % 4, 0x20)]);
  const header = Buffer.alloc(12); header.writeUInt32LE(0x46546C67, 0); header.writeUInt32LE(2, 4); header.writeUInt32LE(12 + 8 + text.length + 8 + bin.length, 8);
  const jsonHeader = Buffer.alloc(8); jsonHeader.writeUInt32LE(text.length, 0); jsonHeader.writeUInt32LE(0x4E4F534A, 4);
  const binHeader = Buffer.alloc(8); binHeader.writeUInt32LE(bin.length, 0); binHeader.writeUInt32LE(0x004E4942, 4);
  return Buffer.concat([header, jsonHeader, text, binHeader, bin]);
}
// Rôle de chaque image d’après les matériaux : la qualité du WebP en dépend.
function imageRoles(json) {
  const roles = new Map(), mark = (info, role) => {
    const texture = info && json.textures?.[info.index];
    const source = texture?.source ?? texture?.extensions?.EXT_texture_webp?.source;
    if (Number.isInteger(source)) roles.set(source, roles.get(source) === 'normal' || role === 'normal' ? 'normal' : roles.get(source) === 'data' || role === 'data' ? 'data' : role);
  };
  for (const material of json.materials || []) {
    const pbr = material.pbrMetallicRoughness || {};
    mark(pbr.baseColorTexture, 'color'); mark(material.emissiveTexture, 'color');
    mark(pbr.metallicRoughnessTexture, 'data'); mark(material.occlusionTexture, 'data'); mark(material.normalTexture, 'normal');
  }
  return roles;
}

(async () => {
  const files = process.argv.slice(2).filter(arg => !arg.startsWith('--')).map(file => path.resolve(file));
  const targets = files.length ? files : walk(path.join(root, 'assets/models'));
  const site = await startStaticServer(); let browser;
  const report = { date: new Date().toISOString(), dry, quality: QUALITY, files: [] };
  try {
    browser = await startBrowser(); const page = browser.page;
    await page.send('Page.navigate', { url: site.url + 'equilibrage.html' });
    await page.waitFor("document.readyState==='complete'", 30000);
    await page.evaluate(`window.encodeWebp = async items => Promise.all(items.map(async ({ data, mime, quality }) => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const bitmap = await createImageBitmap(new Blob([bytes], { type: mime }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height); canvas.getContext('2d').drawImage(bitmap, 0, 0);
      const blob = await canvas.convertToBlob({ type: 'image/webp', quality });
      // Contrôle de qualité : PSNR entre l’original et le WebP décodé (canaux RVB et alpha).
      const decoded = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const check = new OffscreenCanvas(bitmap.width, bitmap.height), cctx = check.getContext('2d', { willReadFrequently: true });
      const a = canvas.getContext('2d').getImageData(0, 0, bitmap.width, bitmap.height).data;
      cctx.drawImage(decoded, 0, 0); const b = cctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
      let sum = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; sum += d * d; }
      const mse = sum / a.length, psnr = mse === 0 ? 99 : 10 * Math.log10(255 * 255 / mse);
      const out = new Uint8Array(await blob.arrayBuffer()); let binary = '';
      for (let i = 0; i < out.length; i += 0x8000) binary += String.fromCharCode(...out.subarray(i, i + 0x8000));
      return { type: blob.type, width: bitmap.width, height: bitmap.height, psnr: Math.round(psnr * 10) / 10, data: btoa(binary) };
    }));
    window.checkGlb = async (data) => {
      const { GLTFLoader } = await import('./js/vendor/GLTFLoader.js');
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(bytes.buffer, '', resolve, reject));
      const maps = new Set(); gltf.scene.traverse(o => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap','emissiveMap']) if (m[k]) maps.add(m[k]); });
      const textures = [...maps];
      await Promise.all(textures.map(t => t.image?.decode ? t.image.decode().catch(() => {}) : null));
      return { animations: gltf.animations.length, meshes: (() => { let n = 0; gltf.scene.traverse(o => { if (o.isMesh) n++; }); return n; })(),
        textures: textures.length, sizes: textures.map(t => [t.image?.width || 0, t.image?.height || 0]) };
    };`);
    let before = 0, after = 0, worst = 99;
    for (const file of targets) {
      const original = fs.readFileSync(file), { json, bin } = readGlb(original);
      const rel = path.relative(root, file).split(path.sep).join('/');
      const candidates = (json.images || []).map((image, index) => ({ image, index }))
        .filter(({ image }) => ['image/png', 'image/jpeg'].includes(image.mimeType) && Number.isInteger(image.bufferView));
      before += original.length;
      if (!candidates.length) { after += original.length; report.files.push({ file: rel, before: original.length, after: original.length, images: 0 }); continue; }
      const views = json.bufferViews.map(view => bin.subarray(view.byteOffset || 0, (view.byteOffset || 0) + view.byteLength));
      const roles = imageRoles(json);
      const encoded = await page.evaluate(`encodeWebp(${JSON.stringify(candidates.map(({ image, index }) => ({
        data: Buffer.from(views[image.bufferView]).toString('base64'), mime: image.mimeType, quality: QUALITY[roles.get(index) || 'color'] })))})`);
      const originalCheck = await page.evaluate(`checkGlb(${JSON.stringify(original.toString('base64'))})`);
      const replaced = new Set(), psnrs = [];
      candidates.forEach(({ image, index }, i) => {
        const result = encoded[i], data = Buffer.from(result.data, 'base64');
        if (result.type !== 'image/webp' || data.length > views[image.bufferView].length * (1 - MIN_GAIN) || result.psnr < MIN_PSNR) return;
        views[image.bufferView] = data; image.mimeType = 'image/webp'; replaced.add(index); psnrs.push(result.psnr);
      });
      if (!replaced.size) { after += original.length; report.files.push({ file: rel, before: original.length, after: original.length, images: 0 }); continue; }
      // Les textures qui pointent vers une image convertie passent par EXT_texture_webp (sans repli PNG/JPEG).
      for (const texture of json.textures || []) {
        if (!replaced.has(texture.source)) continue;
        texture.extensions = { ...(texture.extensions || {}), EXT_texture_webp: { source: texture.source } };
        delete texture.source;
      }
      json.extensionsUsed = [...new Set([...(json.extensionsUsed || []), 'EXT_texture_webp'])];
      json.extensionsRequired = [...new Set([...(json.extensionsRequired || []), 'EXT_texture_webp'])];
      const output = writeGlb(json, views);
      const check = await page.evaluate(`checkGlb(${JSON.stringify(output.toString('base64'))})`);
      const same = check.animations === originalCheck.animations && check.meshes === originalCheck.meshes && check.textures === originalCheck.textures
        && JSON.stringify(check.sizes) === JSON.stringify(originalCheck.sizes) && check.sizes.every(([w, h]) => w > 0 && h > 0);
      if (!same) throw new Error(`${rel} : relecture différente ${JSON.stringify({ originalCheck, check })}`);
      if (!dry) fs.writeFileSync(file, output);
      after += output.length;
      const minPsnr = Math.min(...psnrs); worst = Math.min(worst, minPsnr);
      report.files.push({ file: rel, before: original.length, after: output.length, images: replaced.size, animations: check.animations, textures: check.textures, minPsnr });
      console.log(`${(original.length / 1048576).toFixed(2).padStart(6)} → ${(output.length / 1048576).toFixed(2).padStart(5)} Mo  ${rel} (${replaced.size} texture${replaced.size > 1 ? 's' : ''})`);
    }
    report.before = before; report.after = after; report.worstPsnr = worst;
    console.log(`Qualité : PSNR minimal ${worst} dB (seuil ${MIN_PSNR} dB ; au-delà de 40 dB, aucune différence visible)`);
    console.log(`\nTotal : ${(before / 1048576).toFixed(1)} → ${(after / 1048576).toFixed(1)} Mo${dry ? ' (essai, rien n’est écrit)' : ''}`);
    if (!dry) fs.writeFileSync(path.join(root, 'eredita3D/logs/assets-optimisation.json'), JSON.stringify(report, null, 2) + '\n');
  } finally { if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
