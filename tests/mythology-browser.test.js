'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser } = require('../scripts/export-menu-gif.js');
async function run() {
  const site = await startStaticServer(); let browser;
  async function screenshot(page, name, selector) {
    if (!process.env.EREDITA_MYTHOLOGY_PREVIEW_DIR) return;
    fs.mkdirSync(process.env.EREDITA_MYTHOLOGY_PREVIEW_DIR, { recursive: true });
    const clip = selector ? await page.evaluate(`(() => {const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,scale:3};})()`) : null;
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? {clip} : {}) });
    fs.writeFileSync(path.join(process.env.EREDITA_MYTHOLOGY_PREVIEW_DIR, name + '.png'), Buffer.from(data, 'base64'));
  }
  try {
    browser = await startBrowser(); const page = browser.page;
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: site.url + '?intro=0' });
    await page.waitFor("document.readyState==='complete' && window.Eredita?.MenuScene?.diagnostics.ready && Eredita.GameView?.getState()");
    assert.equal(await page.evaluate('Eredita.Mythology.all.length'), 16);
    assert.equal(await page.evaluate('Eredita.Cards'), undefined);
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-card').length"), 0, 'No new interface mounted automatically');
    const before = await page.evaluate('JSON.stringify(Eredita.GameView.getState())');
    await page.evaluate(`(() => {
      const d = window.mythologyPreview = document.createElement('dialog');
      d.style.cssText = 'width:760px;max-width:calc(100vw - 32px);max-height:calc(100vh - 32px);padding:16px;border:1px solid #b5965c;background:#15140f;overflow:auto;box-sizing:border-box';
      d.append(Eredita.MythologyUI.createPair('u-mazzeru'));
      document.body.append(d); d.showModal();
    })()`);
    await page.waitFor("[...document.querySelectorAll('.mythology-card img')].every(img => img.complete && img.naturalWidth > 0)");
    const transforms = await page.evaluate(`(() => {
      const cards = [...document.querySelectorAll('.mythology-card')];
      return cards.map(card => ({
        title: card.querySelector('h3').textContent,
        card: getComputedStyle(card).transform,
        heading: getComputedStyle(card.querySelector('header')).transform,
        power: getComputedStyle(card.querySelector('.mythology-power')).transform,
        status: getComputedStyle(card.querySelector('.mythology-status')).transform,
        art: getComputedStyle(card.querySelector('.mythology-illustration-crop')).transform,
        clipping: getComputedStyle(card.querySelector('.mythology-illustration-crop')).overflow,
        image: card.querySelector('img').getAttribute('src')
      }));
    })()`);
    assert.equal(transforms[0].art, 'none');
    assert.equal(transforms[1].art, 'matrix(-1, 0, 0, 1, 0, 0)');
    for (const card of transforms) {
      for (const part of ['card','heading','power','status']) assert.equal(card[part], 'none');
      assert.equal(card.title, 'U Mazzeru'); assert.equal(card.clipping, 'hidden');
      assert.equal(card.image, 'assets/mythology/u-mazzeru.webp');
    }
    await screenshot(page, 'mazzeru-gauche-droite');
    // Inspecter les cinq recadrages sur le vrai moteur de mise en page.
    await page.evaluate(`(() => {
      const grid = document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px';
      Eredita.Mythology.all.filter(x=>x.visuals.normal).forEach(x=>grid.append(Eredita.MythologyUI.createCard(x.id)));
      mythologyPreview.replaceChildren(grid);mythologyPreview.style.width='1120px';grid.querySelectorAll('img').forEach(img=>img.loading='eager');
    })()`);
    await page.waitFor("[...document.querySelectorAll('.mythology-card img')].every(img=>img.complete && img.naturalWidth>0)");
    await screenshot(page, 'illustrations-disponibles');
    await page.evaluate("mythologyPreview.replaceChildren(Eredita.MythologyUI.createPair('u-magu'))");
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-card img').length"), 2);
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-missing').length"), 0);
    assert.equal(await page.evaluate("[...document.querySelectorAll('.mythology-status')].every(el=>el.textContent==='Pouvoir disponible')"), true);
    assert.equal(await page.evaluate('JSON.stringify(Eredita.GameView.getState())'), before);
    await screenshot(page, 'pouvoir-et-image-manquants');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await page.evaluate("mythologyPreview.replaceChildren(Eredita.MythologyUI.createPair('squadra-arozza'))");
    await page.waitFor("[...document.querySelectorAll('.mythology-card img')].every(img=>img.complete && img.naturalWidth>0)");
    assert.ok(await page.evaluate('mythologyPreview.scrollWidth <= mythologyPreview.clientWidth + 1'), 'No horizontal overflow on mobile');
    await screenshot(page, 'paire-mobile');
    await page.evaluate('mythologyPreview.close();mythologyPreview.remove()');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
    await page.click('[data-menu-screen="legends"]');
    // Bibliothèque : une étagère par classe, un livre par légende ; la fiche du grimoire sort du livre ouvert.
    await page.waitFor("!!document.querySelector('.legend-library')");
    assert.equal(await page.evaluate("document.querySelectorAll('.legend-book').length"), 16);
    const shelves = await page.evaluate("[...document.querySelectorAll('.legend-shelf')].map(s=>[s.dataset.category,[...s.querySelectorAll('.legend-book')].filter(b=>Eredita.Mythology.get(b.dataset.legendId).gameplay.category===s.dataset.category).length,s.querySelectorAll('.legend-book').length])");
    assert.deepEqual(shelves, [['attaque', 4, 4], ['defense', 4, 4], ['enchantement', 4, 4], ['ressource-utilitaire', 4, 4]], 'Chaque livre est rangé sur l’étagère de sa classe');
    const reader = "document.querySelector('.legend-reader')";
    const openLegend = async id => {
      if (await page.evaluate(`!${reader}.hidden`)) { await page.click('.legend-reader-close'); await page.waitFor(`${reader}.hidden`); }
      await page.evaluate(`document.querySelector('.legend-book[data-legend-id="${id}"]').scrollIntoView({block:'center',behavior:'instant'})`);
      await page.click(`.legend-book[data-legend-id="${id}"]`);
      await page.waitFor(`${reader}.dataset.state==='open' && document.querySelector('.mythology-codex-feature .mythology-card').dataset.legendId==='${id}'`);
    };
    await page.click('.legend-book[data-legend-id="u-mazzeru"]');
    assert.ok(await page.evaluate(`${reader}.getAnimations({subtree:true}).length>0 && document.querySelector('.legend-book[data-legend-id="u-mazzeru"]').classList.contains('is-out')`), 'Le livre quitte l’étagère et s’ouvre en s’animant');
    await page.waitFor(`${reader}.dataset.state==='open'`);
    assert.ok(await page.evaluate("document.querySelector('.legend-projection').getBoundingClientRect().bottom<=document.querySelector('.legend-desk').getBoundingClientRect().top+8"), 'La fiche s’élève au-dessus du livre ouvert');
    assert.equal(await page.evaluate("document.querySelectorAll('.legend-book-pages .mythology-codex-description, .legend-open-book p').length"), 0, 'Le texte sort du livre : ses pages restent libres');
    // Décor dessiné en CSS (pierre, noyer, bougies) : plus d’image de fond peinte.
    assert.doesNotMatch(await page.evaluate("getComputedStyle(document.querySelector('.legends-screen')).backgroundImage"), /deck-library|\.(webp|png|jpe?g)/);
    assert.deepEqual(await page.evaluate("[document.querySelectorAll('.legend-shelf > .legend-candle').length, document.querySelectorAll('.legend-shelf-filler[aria-hidden=\"true\"] .legend-filler-spine').length>0, document.querySelectorAll('.legend-shelf-filler .legend-book, .legend-shelf-filler button').length, document.querySelectorAll('.legend-reader-backdrop .legend-candle').length]"), [4, true, 0, 2], 'Bougies et livres anonymes décoratifs, hors des livres cliquables');
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-codex-description p').length"), 2, 'Le grimoire présente les effets et leurs limites en paragraphes');
    await page.waitFor("document.querySelector('.mythology-codex-feature img').complete");
    const control = '.mythology-codex-crystal', stage = '.mythology-codex-crystal-stage';
    await page.waitFor("document.querySelector('" + stage + "').dataset.ready==='true'");
    const powerLayout = await page.evaluate(`(() => {
      const feature=document.querySelector('.mythology-codex-feature');
      window.codexArt=feature.querySelector('img');
      return {image:codexArt.getBoundingClientRect().x,description:feature.querySelector('.mythology-codex-description').textContent};
    })()`);
    assert.equal(await page.evaluate(`document.querySelector('${stage}').dataset.color`), '#c73d4d', 'Le cristal reprend la couleur du catalogue');
    await page.send('Input.dispatchMouseEvent', {type:'mouseMoved',x:30,y:30});
    await page.waitFor(`document.querySelector('${stage}').dataset.magic==='true' && document.querySelector('${stage}').dataset.lightning==='false'`);
    await page.evaluate(`window.ambientPaints=0;window.ambientObserver=new MutationObserver(records=>ambientPaints+=records.length);
      ambientObserver.observe(document.querySelector('${stage}'),{attributes:true,attributeFilter:['data-phase']});`);
    await page.waitFor('ambientPaints>=3');
    await page.evaluate('ambientObserver.disconnect()');
    await screenshot(page, 'grimoire-magie-permanente');
    await screenshot(page, 'cristal-particules-permanentes', stage);
    const hover = await page.evaluate(`(() => {const r=document.querySelector('${control}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await page.send('Input.dispatchMouseEvent', {type:'mouseMoved', ...hover});
    await page.waitFor(`document.querySelector('${stage}').dataset.phase==='enchanted'`);
    assert.equal(await page.evaluate(`document.querySelector('${stage}').dataset.lightning`), 'true', 'Les éclairs s’allument au survol');
    await screenshot(page, 'grimoire-desktop');
    await screenshot(page, 'cristal-eclairs-surface', stage);
    await page.send('Input.dispatchMouseEvent', {type:'mouseMoved',x:30,y:30});
    await page.waitFor(`document.querySelector('${stage}').dataset.lightning==='false' && document.querySelector('${stage}').dataset.magic==='true'`);
    await page.click(control);
    const run = await page.evaluate(`document.querySelector('${stage}').dataset.run`);
    await page.evaluate(`document.querySelector('${control}').click();document.querySelector('${control}').click()`);
    assert.equal(await page.evaluate(`document.querySelector('${stage}').dataset.run`), run, 'Les clics répétés ne doublent pas l’éclatement');
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='story' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    const story = await page.evaluate(`(() => {
      const feature=document.querySelector('.mythology-codex-feature'), image=feature.querySelector('img').getBoundingClientRect();
      return {sameImage:feature.querySelector('img')===codexArt,x:image.x,
        crystal:feature.querySelector('${control}').getBoundingClientRect().right,
        copy:feature.querySelector('.mythology-codex-copy').getBoundingClientRect().left,
        imageRight:image.right,text:feature.querySelector('.mythology-codex-story').textContent};
    })()`);
    assert.equal(story.sameImage, true, 'L’illustration reste intacte pendant le glissement');
    assert.ok(story.x < powerLayout.image - 100 && story.crystal < story.x && story.copy > story.imageRight, 'Histoire : cristal à gauche, illustration déplacée à gauche, récit à droite');
    assert.match(story.text, /Mandrache/); assert.doesNotMatch(story.text, /Source|Université|Fogacci|https?:/);
    await screenshot(page, 'grimoire-histoire-desktop');
    await page.send('Input.dispatchMouseEvent', {type:'mouseMoved',x:30,y:30});
    assert.equal(await page.evaluate(`document.querySelector('${stage}').dataset.lightning`), 'false', 'Le focus reçu par clic ne maintient pas les éclairs après la sortie du pointeur');
    assert.ok(await page.evaluate(`(() => {const body=document.querySelector('.mythology-codex-story');body.scrollTop=body.scrollHeight;
      return body.lastElementChild.getBoundingClientRect().bottom<=body.getBoundingClientRect().bottom+1;})()`), 'Le récit complet peut être lu jusqu’au dernier paragraphe');
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='power' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-description').textContent"), powerLayout.description);
    assert.ok(Math.abs(await page.evaluate("document.querySelector('.mythology-codex-feature img').getBoundingClientRect().x") - powerLayout.image) < 1, 'L’image retrouve exactement sa position initiale');
    await page.evaluate(`document.querySelector('${control}').focus()`);
    for (const [key,code,target] of [['Enter','Enter','story'],[' ','Space','power']]) {
      const windowsVirtualKeyCode = key === 'Enter' ? 13 : 32;
      await page.send('Input.dispatchKeyEvent', {type:'keyDown',key,code,windowsVirtualKeyCode,text:key === 'Enter' ? '\r' : ' '});
      await page.send('Input.dispatchKeyEvent', {type:'keyUp',key,code,windowsVirtualKeyCode});
      await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='${target}' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    }
    // Vidéo de référence : le Lion de Roccapina (A Strega Bianca est archivée depuis le 2 décembre 2026).
    await openLegend('lion-roccapina');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-video').getAttribute('src')"), null, 'Le MP4 n’est pas téléchargé avant le clic');
    await page.evaluate(`window.cinemaVideo=document.querySelector('.mythology-codex-video');window.cinemaImage=document.querySelector('.mythology-codex-feature img');
      window.flashPeak=0;window.flashUntil=performance.now()+6000;
      requestAnimationFrame(function sample(){const node=document.querySelector('.mythology-codex-media-flash');
        if(node)flashPeak=Math.max(flashPeak,Number.parseFloat(getComputedStyle(node).opacity));
        if(performance.now()<flashUntil)requestAnimationFrame(sample);});`);
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='story' && document.querySelector('.mythology-illustration.has-motion') && !cinemaVideo.paused && cinemaVideo.readyState>=2 && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.deepEqual(await page.evaluate('({muted:cinemaVideo.muted,loop:cinemaVideo.loop,inline:cinemaVideo.playsInline,width:cinemaVideo.videoWidth,height:cinemaVideo.videoHeight})'),
      {muted:true,loop:true,inline:true,width:1280,height:720});
    assert.ok(Math.abs(await page.evaluate('cinemaVideo.duration') - 10.027) < .03, 'La boucle du Lion dure 10 secondes');
    assert.equal(await page.evaluate('cinemaVideo.playbackRate'), 1, 'Le Lion se lit en boucle dans le sens normal');
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.mythology-codex-media-flash')).backgroundColor"), 'rgb(255, 255, 255)');
    assert.match(await page.evaluate('cinemaVideo.currentSrc'), /\/-redita\/assets\/mythology\/lion-roccapina-motion\.mp4$/);
    assert.ok(await page.evaluate('flashPeak>0 && flashPeak<=.29'), 'Un flash blanc léger accompagne la révélation de la vidéo');
    await page.evaluate('window.cinemaAt=cinemaVideo.currentTime;window.cinemaFrames=cinemaVideo.getVideoPlaybackQuality().totalVideoFrames');
    await page.waitFor('cinemaVideo.currentTime>cinemaAt+.2 && cinemaVideo.getVideoPlaybackQuality().totalVideoFrames>cinemaFrames+2');
    await screenshot(page, 'lion-video-desktop');
    await page.evaluate('cinemaVideo.currentTime=cinemaVideo.duration-.15');
    await page.waitFor('cinemaVideo.currentTime<1 && !cinemaVideo.paused');
    await page.evaluate('flashPeak=0;flashUntil=performance.now()+6000');
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='power' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("cinemaVideo.paused && !document.querySelector('.mythology-illustration.has-motion') && document.querySelector('.mythology-codex-feature img')===cinemaImage"), true, 'Le retour restaure exactement la même image et arrête la vidéo');
    assert.ok(await page.evaluate('flashPeak>0 && flashPeak<=.29'), 'Le retour à l’image utilise le même flash léger');
    await screenshot(page, 'lion-retour-image');
    await page.evaluate(`cinemaVideo.play=()=>Promise.reject(new DOMException('Lecture bloquée pour ce test','NotAllowedError'));`);
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='story' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("cinemaVideo.paused && !document.querySelector('.mythology-illustration.has-motion')"), true, 'Une lecture refusée conserve l’image sans erreur JavaScript');
    await openLegend('a-stregha');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-video').getAttribute('src')"), null, 'Le clip de A Strega attend le clic sur le cristal');
    await page.evaluate(`window.stregaVideo=document.querySelector('.mythology-codex-video');window.stregaImage=document.querySelector('.mythology-codex-feature img');
      window.stregaFlashPeak=0;window.stregaFlashUntil=performance.now()+6000;
      requestAnimationFrame(function sample(){const node=document.querySelector('.mythology-codex-media-flash');
        if(node)stregaFlashPeak=Math.max(stregaFlashPeak,Number.parseFloat(getComputedStyle(node).opacity));
        if(performance.now()<stregaFlashUntil)requestAnimationFrame(sample);});`);
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='story' && document.querySelector('.mythology-illustration.has-motion') && !stregaVideo.paused && stregaVideo.readyState>=2 && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.deepEqual(await page.evaluate('({width:stregaVideo.videoWidth,height:stregaVideo.videoHeight,loop:stregaVideo.loop,muted:stregaVideo.muted,inline:stregaVideo.playsInline,playbackRate:stregaVideo.playbackRate})'),
      {width:1280,height:720,loop:true,muted:true,inline:true,playbackRate:1});
    // La piste audio du fichier original peut porter la durée exposée par Chrome à 10,005 s.
    assert.ok(await page.evaluate('stregaVideo.duration>=10 && stregaVideo.duration<10.01'), 'A Strega utilise toute la vidéo en lecture normale');
    assert.match(await page.evaluate('new URL(stregaVideo.currentSrc).pathname'), /\/-redita\/assets\/mythology\/a-stregha-motion\.mp4$/);
    assert.equal(await page.evaluate("new URL(stregaVideo.currentSrc).searchParams.get('v')"), '8cb577fb', 'Le clip fourni est chargé avec sa nouvelle version');
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.mythology-codex-media-flash')).backgroundColor"), 'rgb(66, 181, 138)', 'Le flash de A Strega est vert');
    assert.ok(await page.evaluate('stregaFlashPeak>0 && stregaFlashPeak<=.29'), 'Le flash vert accompagne la révélation de la vidéo');
    await page.evaluate('window.stregaAt=stregaVideo.currentTime;window.stregaFrames=stregaVideo.getVideoPlaybackQuality().totalVideoFrames');
    await page.waitFor('stregaVideo.currentTime>stregaAt+.2 && stregaVideo.getVideoPlaybackQuality().totalVideoFrames>stregaFrames+2');
    await screenshot(page, 'strega-video-desktop');
    await page.evaluate('stregaVideo.currentTime=stregaVideo.duration-.15');
    await page.waitFor('stregaVideo.currentTime<1 && !stregaVideo.paused');
    await page.evaluate('stregaFlashPeak=0;stregaFlashUntil=performance.now()+6000');
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='power' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("stregaVideo.paused && !document.querySelector('.mythology-illustration.has-motion') && document.querySelector('.mythology-codex-feature img')===stregaImage"), true, 'Le retour restaure l’illustration de A Strega et arrête sa vidéo');
    assert.ok(await page.evaluate('stregaFlashPeak>0 && stregaFlashPeak<=.29'), 'Le retour à l’illustration utilise aussi le flash vert');
    await openLegend('l-orcu');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-video').getAttribute('src')"), null, 'Le clip de l’Orcu attend le clic sur son cristal');
    await page.evaluate(`window.orcuVideo=document.querySelector('.mythology-codex-video');window.orcuImage=document.querySelector('.mythology-codex-feature img');
      window.orcuPlayback={loops:0,max:0,last:0};
      orcuVideo.addEventListener('timeupdate',()=>{const t=orcuVideo.currentTime;
        if(orcuPlayback.last>orcuVideo.duration-1 && t<1)orcuPlayback.loops++;
        orcuPlayback.max=Math.max(orcuPlayback.max,t);orcuPlayback.last=t;});`);
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-illustration.has-motion') && !orcuVideo.paused && orcuVideo.readyState>=2 && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.deepEqual(await page.evaluate('({width:orcuVideo.videoWidth,height:orcuVideo.videoHeight,loop:orcuVideo.loop,muted:orcuVideo.muted,inline:orcuVideo.playsInline,rate:orcuVideo.playbackRate})'),
      {width:1280,height:720,loop:true,muted:true,inline:true,rate:1});
    // Chrome inclut 26,667 ms supplémentaires de la piste audio du MP4 fourni.
    assert.ok(await page.evaluate('orcuVideo.duration>=10 && orcuVideo.duration<10.03'), 'Le clip de l’Orcu est conservé en entier');
    assert.match(await page.evaluate('orcuVideo.currentSrc'), /\/-redita\/assets\/mythology\/l-orcu-motion\.mp4$/);
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.mythology-codex-media-flash')).backgroundColor"), 'rgb(255, 255, 255)');
    await screenshot(page, 'orcu-video-desktop');
    await page.waitFor('orcuPlayback.loops>=2 && !orcuVideo.paused && orcuVideo.getVideoPlaybackQuality().totalVideoFrames>240', 25000);
    assert.ok(await page.evaluate('orcuPlayback.max>9.5'), 'Deux lectures complètes reprennent naturellement au début');
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='power' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("orcuVideo.paused && !document.querySelector('.mythology-illustration.has-motion') && document.querySelector('.mythology-codex-feature img')===orcuImage"), true, 'Le second clic restaure l’image de l’Orcu et arrête sa vidéo');
    await openLegend('u-diavulu');
    assert.equal(await page.evaluate("orcuVideo.paused && !orcuVideo.hasAttribute('src')"), true, 'Changer de légende libère le clip de l’Orcu');
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('.mythology-codex-media-flash')).backgroundColor"), 'rgb(255, 255, 255)', 'La couleur verte ne se propage pas aux autres légendes');
    assert.equal(await page.evaluate("stregaVideo.paused && !stregaVideo.hasAttribute('src')"), true, 'Changer de légende libère le clip de A Strega');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-description').textContent"), 'Anéantit le village de votre adversaire.');
    await page.evaluate("window.diavuleVideo=document.querySelector('.mythology-codex-video');window.diavuleImage=document.querySelector('.mythology-codex-feature img')");
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-illustration.has-motion') && !diavuleVideo.paused && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.deepEqual(await page.evaluate('({width:diavuleVideo.videoWidth,height:diavuleVideo.videoHeight,duration:diavuleVideo.duration,loop:diavuleVideo.loop,muted:diavuleVideo.muted})'),{width:1280,height:720,duration:10,loop:true,muted:true});
    assert.match(await page.evaluate('diavuleVideo.currentSrc'),/u-diavulu-story\.mp4$/);
    await screenshot(page,'diavule-video-desktop');
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='power' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.equal(await page.evaluate("diavuleVideo.paused && !document.querySelector('.mythology-illustration.has-motion') && document.querySelector('.mythology-codex-feature img')===diavuleImage"),true);
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-description').textContent"),'Anéantit le village de votre adversaire.');
    await openLegend('u-mazzeru');
    assert.equal(await page.evaluate("cinemaVideo.paused && !cinemaVideo.hasAttribute('src')"), true, 'Changer de légende libère la source vidéo');
    await page.send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    const lore = await page.evaluate(`(async () => {
      const results=[], wait=()=>new Promise(resolve=>setTimeout(resolve,20)), reader=document.querySelector('.legend-reader');
      for (const card of document.querySelectorAll('.legend-book')) {
        if (!reader.hidden) { document.querySelector('.legend-reader-close').click(); while (!reader.hidden) await wait(); }
        card.click(); while (reader.dataset.state!=='open') await wait();
        const description=document.querySelector('.mythology-codex-description');
        if (!description.textContent.trim() || description.scrollWidth > description.clientWidth + 1) throw new Error('Description illisible : ' + card.dataset.legendId);
        document.querySelector('${control}').click();
        const legend=Eredita.Mythology.get(card.dataset.legendId), body=document.querySelector('.mythology-codex-story');
        if(legend.visuals.motion && (document.querySelector('video').hasAttribute('src') || !document.querySelector('video').paused)) throw new Error('Lecture automatique en mouvement réduit');
        results.push({id:legend.id,subtitle:body.querySelector('p').textContent,
          paragraphs:[...body.querySelectorAll('p')].slice(1).map(p=>p.textContent),
          expected:legend.lore,view:document.querySelector('.mythology-codex-feature').dataset.view});
      }
      return results;
    })()`);
    for (const item of lore) {
      assert.equal(item.view, 'story'); assert.equal(item.subtitle, item.expected.subtitle);
      assert.deepEqual(item.paragraphs, item.expected.paragraphs, 'Récit complet et correctement associé : ' + item.id);
      assert.doesNotMatch(item.paragraphs.join(' '), /Sources?\s*:|Université de Corse|corse-evasion\.fr|Corsicatheque|Corsica Linea|\+1/);
    }
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-codex-crystal canvas').length"), 1, 'Une seule instance 3D pour les seize légendes');
    await page.send('Emulation.setEmulatedMedia', {features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
    await openLegend('u-mazzeru');
    await page.evaluate(`document.querySelector('${control}').click();document.querySelector('.legend-reader-nav.is-next').click()`);
    await page.waitFor(`${reader}.dataset.state==='open' && document.querySelector('.mythology-codex-feature h3').textContent==='L’Orcu'`);
    await page.evaluate('new Promise(resolve=>setTimeout(resolve,1300))');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-feature').dataset.view"), 'power', 'Changer de livre annule la transition précédente');
    await openLegend('oeil-sainte-lucie');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-feature h3').textContent"), 'Œil de Sainte-Lucie');
    await page.evaluate("document.querySelector('.legend-reader-close').focus()");
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft', code: 'ArrowLeft' });
    await page.waitFor(`${reader}.dataset.state==='open' && document.querySelector('.mythology-codex-feature h3').textContent==='U Diavule'`);
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-feature .mythology-category').textContent"), 'Enchantement');
    assert.equal(await page.evaluate('JSON.stringify(Eredita.GameView.getState())'), before, 'Reading and filtering the grimoire never changes a game');
    await screenshot(page, 'grimoire-categorie');
    await openLegend('u-diavulu');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-description').textContent"), 'Anéantit le village de votre adversaire.', 'La description spéciale de U Diavule est conservée');
    await page.click('.legend-reader-close'); await page.waitFor(`${reader}.hidden`);
    await page.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await page.evaluate("document.querySelector('.legends-panel').scrollTop=0");
    await screenshot(page, 'grimoire-mobile');
    assert.ok(await page.evaluate("document.querySelector('.legends-panel').scrollWidth<=document.querySelector('.legends-panel').clientWidth"));
    await openLegend('a-fata');
    await page.waitFor("document.querySelector('.mythology-codex-feature h3').textContent==='A Fata'");
    await page.send('Emulation.setTouchEmulationEnabled', {enabled:true});
    const touch = await page.evaluate(`(() => {const e=document.querySelector('${control}');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await page.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[touch]});
    await page.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    await page.waitFor(`document.querySelector('.mythology-codex-feature').dataset.view==='story' && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.match(await page.evaluate("document.querySelector('.mythology-codex-story').textContent"), /Rizzanese/);
    assert.ok(await page.evaluate("document.querySelector('.legend-reader').scrollWidth<=document.querySelector('.legend-reader').clientWidth"), 'Le récit et le cristal restent dans l’écran mobile');
    await screenshot(page, 'grimoire-histoire-mobile');
    for (const [legendId, name, duration, tolerance = .01] of [['lion-roccapina', 'lion', 10.027, .03], ['a-stregha', 'strega', 10], ['l-orcu', 'orcu', 10, .03]]) {
      await openLegend(legendId);
      await page.evaluate(`document.querySelector('${control}').scrollIntoView({block:'center',behavior:'instant'})`);
      const movieTouch = await page.evaluate(`(() => {const r=document.querySelector('${control}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
      await page.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[movieTouch]});
      await page.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
      await page.waitFor(`document.querySelector('.mythology-illustration.has-motion') && !document.querySelector('.mythology-codex-video').paused && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
      assert.equal(await page.evaluate('document.querySelector(".mythology-codex-video").playsInline && document.querySelector(".mythology-codex-video").muted'), true);
      assert.ok(Math.abs(await page.evaluate('document.querySelector(".mythology-codex-video").duration') - duration) < tolerance);
      assert.equal(await page.evaluate('document.querySelector(".mythology-codex-video").playbackRate'), 1);
      assert.ok(await page.evaluate("document.querySelector('.legend-reader').scrollWidth<=document.querySelector('.legend-reader').clientWidth"), 'La vidéo conserve le parallélogramme sans débordement mobile');
      await screenshot(page, name + '-video-mobile');
    }
    await openLegend('u-diavulu');
    await page.evaluate(`document.querySelector('${control}').scrollIntoView({block:'center',behavior:'instant'})`);
    await page.click(control);
    await page.waitFor(`document.querySelector('.mythology-illustration.has-motion') && !document.querySelector('.mythology-codex-video').paused && document.querySelector('${control}').getAttribute('aria-disabled')==='false'`);
    assert.ok(await page.evaluate("document.querySelector('.legends-panel').scrollWidth<=document.querySelector('.legends-panel').clientWidth"));
    await screenshot(page,'diavule-flamme-mobile');
    await page.send('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value:'reduce'}] });
    await openLegend('u-magu');
    assert.equal(await page.evaluate("document.querySelector('.mythology-codex-feature h3').textContent"), 'U Magu');
    assert.match(await page.evaluate("document.querySelector('.mythology-codex-description').textContent"), /Un seul nouvel habitant par village/);
    assert.ok(await page.evaluate("document.querySelector('.legend-reader').scrollWidth<=document.querySelector('.legend-reader').clientWidth"), 'Les descriptions détaillées tiennent sur mobile');
    await page.click('.legend-reader-close'); await page.waitFor(`${reader}.hidden`);
    await page.evaluate("document.querySelector('#menu-back').scrollIntoView({block:'center'})");
    await page.click('#menu-back');
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-codex-crystal canvas, .legend-library, .legend-reader').length"), 0, 'La bibliothèque, son livre et le renderer sont libérés à la fermeture du menu');
    await page.click('[data-menu-screen="legends"]');
    await openLegend('u-mazzeru');
    await page.waitFor(`document.querySelector('${stage}').dataset.ready==='true'`);
    assert.equal(await page.evaluate("document.querySelectorAll('.mythology-codex-crystal canvas').length"), 1);
    await page.click('.legend-reader-close'); await page.waitFor(`${reader}.hidden`);
    await page.click('#menu-back');
    await page.click('[data-menu-screen="play"]');
    await page.waitFor("!!document.querySelector('#training-button')");
    await page.click('#training-button');
    await page.waitFor("Eredita.Network.mode==='solo'");
    await page.evaluate("Eredita.GameView.command('confirmBiomes','red','keep');Eredita.GameView.command('start')");
    await page.waitFor("Eredita.GameView.getState().phase==='running' && Eredita.GameView.getState().preparationRemaining>0");
    assert.equal(await page.evaluate('Eredita.GameView.getState().players.red.cards'), undefined);
    assert.equal(await page.evaluate('Eredita.MythologySession.diagnostics.privateView.pendingCount'), 1);
    assert.deepEqual(page.errors, []); assert.deepEqual(page.badResponses, []);
    console.log('Bibliothèque et grimoire : livres par classe, fiche sortant du livre, cristal, récits, vidéo H.264 en boucle, flashs aller-retour, image de secours, mobile tactile, mouvement réduit, nettoyage et lancement de partie sous /-redita/ validés.');
  } finally { await browser?.close(); await new Promise(resolve => site.server.close(resolve)); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
