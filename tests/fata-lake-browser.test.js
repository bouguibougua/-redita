'use strict';
// Lac d'A Fata (2 décembre 2026) : un vrai lac dans une de ses propres régions, dans le coin fixe de son biome ;
// glisser un habitant dessus en fait un pêcheur (Boucherie requise), installé sur la rive. Plateaux 3D et 2D.
// Captures : EREDITA_LAKE_SCREENSHOTS=<dossier>.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

(async () => {
  const site = await startStaticServer(); let browser;
  const shots = process.env.EREDITA_LAKE_SCREENSHOTS;
  try {
    browser = await startBrowser(); const p = browser.page;
    const capture = async (name, clip) => {
      if (!shots) return;
      const image = await p.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
      fs.writeFileSync(path.join(shots, name + '.png'), Buffer.from(image.data, 'base64'));
    };
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.send('Page.navigate', { url: site.url + '?intro=0&quality=medium' });
    await p.waitFor("document.readyState==='complete' && Eredita.GameView?.getState() && Eredita.ResidentDrag && Eredita.Board3D?.ready", 90000);
    await p.click('[data-menu-screen="play"]'); await p.click('#training-button'); await p.waitFor("Eredita.Network.mode==='solo'");
    await p.evaluate("(()=>{const s=Eredita.GameView.getState();for(const id of ['red','blue'])s.players[id].villages.forEach(v=>{v.biome='plaine';v.slots=Eredita.Biomes.createSlots('plaine');});Eredita.UI.render(s);})()");
    await p.click('[data-setup-action="keep"][data-player="red"]'); await p.click('#start-game');
    await p.waitFor("Eredita.GameView.getState().phase==='running'");
    await p.evaluate(`(()=>{const E=Eredita,s=window.S=E.GameView.getState();E.AI.update=()=>false;s.preparationRemaining=0;
      document.querySelector('#game-objectives:not([hidden]) [data-objectives-hide]')?.click();
      let next=0;window.cast=(playerId,target)=>E.MythologyEffects.activate(s,{epoch:s.reinforcementEpoch,playerId,legendId:'a-fata',target,activationId:'lake-'+(++next)});
      E.GameView.selectVillage('red',0);E.UI.render(s);})()`);

    // Jamais chez l'adversaire ; le lac se pose à l'endroit prévu de la Plaine.
    assert.equal(await p.evaluate("cast('red',{playerId:'blue',lane:0}).accepted"), false, 'Région adverse refusée');
    assert.equal(await p.evaluate("cast('red',{playerId:'red',lane:0}).accepted"), true);
    const lake = await p.evaluate("S.players.red.villages[0].terrain.lake");
    const [spotX, spotZ] = await p.evaluate("Eredita.Config.fataLake.spots.plaine");
    const sideLimit = await p.evaluate("Eredita.Config.fataLake.sideLimit");
    assert.ok(spotX > 0 && Math.abs(lake.x + lake.rx - sideLimit) < 1e-3 && Math.abs(lake.z - spotZ) < .1, `Coin fixe (${lake.x}, ${lake.z})`);

    // 3D : eau tournée vers le ciel (visible d'en haut), rive, roseaux et massettes.
    await p.evaluate("Eredita.Board3D.update(S, true)");
    await p.waitFor("(()=>{let n=0;Eredita.Board3D.getXRContext().world.traverse(o=>{if(o.name==='fata-lake')n++;});return n===1;})()", 30000);
    const model = await p.evaluate(`(()=>{let lake;Eredita.Board3D.getXRContext().world.traverse(o=>{if(o.name==='fata-lake')lake=o;});
      const water=lake.getObjectByName('fata-lake-water'),normal=water.geometry.attributes.normal;
      return {tile:lake.parent.userData.playerId+lake.parent.userData.lane,up:Math.min(...Array.from({length:normal.count},(_,i)=>normal.getY(i))),
        bank:!!lake.getObjectByName('fata-lake-bank'),reeds:lake.getObjectByName('fata-lake-reeds').count,cattails:lake.getObjectByName('fata-lake-cattails').count};})()`);
    assert.equal(model.tile, 'red0');
    assert.ok(model.up > .99, `Eau visible d'en haut (normale ${model.up})`);
    assert.ok(model.bank && model.reeds >= 40 && model.cattails > 0, JSON.stringify(model));
    await delay(1200);
    await p.evaluate("S.paused=true"); await capture('lac-3d'); await p.evaluate("S.paused=false");

    const mouse = (type, x, y, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    const card = id => `#residents-panel [data-select-resident="red-0-habitant-${id}"]`;
    const center = selector => p.evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];})()`);
    const resident = id => p.evaluate(`(()=>{const r=S.players.red.villages[0].residents.find(r=>r.id==='red-0-habitant-${id}');return {mission:r.pendingMission||r.mission,profession:r.pendingProfession||r.profession};})()`);
    const popup = () => p.evaluate("(()=>{const g=document.querySelector('.resident-drag');return g?{state:g.dataset.state,text:g.textContent}:null})()");
    async function drag(id, [x, y]) {
      const [sx, sy] = await center(card(id));
      await mouse('mouseMoved', sx, sy, 0); await mouse('mousePressed', sx, sy, 1);
      for (let step = 1; step <= 6; step += 1) await mouse('mouseMoved', sx + (x - sx) * step / 6, sy + (y - sy) * step / 6, 1);
      await delay(200);
      const shown = await popup();
      await mouse('mouseReleased', x, y, 0); await delay(250);
      return shown;
    }
    const water3d = await p.evaluate(`(()=>{const c=document.querySelector('#battlefield-3d canvas');const r=c.getBoundingClientRect();
      for(let y=r.top+6;y<r.bottom;y+=6)for(let x=r.left+6;x<r.right;x+=6){if(document.elementFromPoint(x,y)!==c)continue;
        const h=Eredita.Board3D.dropTargetAt(x,y);if(h&&h.lake&&h.playerId==='red'&&h.lane===0)return [x,y];}return null;})()`);
    assert.ok(water3d, 'Lac visé sur le plateau 3D');

    // Sans Boucherie : la pêche est refusée, comme avec le bouton ; avec elle, l'habitant devient pêcheur.
    let shown = await drag(1, water3d);
    assert.deepEqual([shown.state, /Pêche · Pêcheur/.test(shown.text), /Boucherie requise/.test(shown.text)], ['refused', true, true], `Sans Boucherie : ${shown.text}`);
    assert.equal((await resident(1)).mission, 'disponible');
    await p.evaluate("Eredita.Buildings.buildT1(S,'red',0,'boucherie');Eredita.UI.render(S)");
    shown = await drag(1, water3d);
    assert.equal(shown.state, 'allowed', shown.text);
    assert.deepEqual(await resident(1), { mission: 'peche', profession: 'pecheur' }, '3D : lac → Pêche');
    const shore = await p.evaluate(`(()=>{const E=Eredita,v=S.players.red.villages[0],r=v.residents.find(r=>r.id==='red-0-habitant-1'),pt=E.CharacterAI.residentPoint(S,v,r),b=E.Config.characterAI.bodyRadius;
      return [E.FataLake.wet(S,pt,b),E.FataLake.wet(S,pt,b+.15)];})()`);
    assert.deepEqual(shore, [false, true], 'Le pêcheur se tient sur la rive');

    // Un seul lac par région.
    assert.equal(await p.evaluate("Eredita.MythologyEffects.quote(S,'red','a-fata',{playerId:'red',lane:0}).reason"), 'Cette région a déjà un lac.');
    assert.deepEqual(p.errors, []);
    console.log('Lac d’A Fata : région alliée seulement, endroit fixe, eau visible en 3D, glisser un habitant dessus en fait un pêcheur sur la rive (Boucherie requise).');
  } finally {
    await browser?.close();
    await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
