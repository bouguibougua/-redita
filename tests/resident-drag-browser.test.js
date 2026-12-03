'use strict';
// Glisser-déposer des habitants (30 novembre 2026) : de vrais glisser-déposer à la souris depuis le panneau Habitants,
// sur le plateau 3D. Chaque cible donne son ordre (tâche + métier), le popup suit le curseur, les refus
// s’expliquent, une autre colonne n’est permise qu’avec Tacticien prêt, Échap annule et un simple clic sélectionne.
const assert = require('node:assert/strict');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

(async () => {
  const site = await startStaticServer(); let browser;
  try {
    browser = await startBrowser(); const p = browser.page;
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await p.send('Page.navigate', { url: site.url + '?intro=0&quality=low' });
    await p.waitFor("document.readyState==='complete' && Eredita.GameView?.getState() && Eredita.ResidentDrag && Eredita.Board3D?.ready", 90000);
    await p.click('[data-menu-screen="play"]'); await p.click('#training-button'); await p.waitFor("Eredita.Network.mode==='solo'");
    // Terrain fixé (Plaines partout) pour des zones prévisibles.
    await p.evaluate("(()=>{const s=Eredita.GameView.getState();for(const id of ['red','blue'])s.players[id].villages.forEach(v=>{v.biome='plaine';v.slots=Eredita.Biomes.createSlots('plaine');});Eredita.UI.render(s);})()");
    await p.click('[data-setup-action="keep"][data-player="red"]'); await p.click('#start-game');
    await p.waitFor("Eredita.GameView.getState().phase==='running'");
    const livestockSlot = await p.evaluate(`(()=>{const E=Eredita,s=window.dragState=E.GameView.getState();E.AI.update=()=>false;s.preparationRemaining=0;
      E.Crops.place(s,'red',0,0,'ble');E.Buildings.buildT1(s,'red',0,'bergerie');
      const slots=s.players.red.villages[0].slots,animal=slots.findIndex(slot=>slot.type==='animal'),free=animal>0?animal:slots.findIndex((slot,i)=>i>0&&E.Livestock.canPlace(s,'red',0,i,'chevre'));E.Livestock.place(s,'red',0,free,'chevre');
      E.Crops.place(s,'blue',0,0,'ble');E.GameView.selectVillage('red',0);E.UI.render(s);return free;})()`);
    assert.ok(livestockSlot > 0, 'Un élevage rouge est posé');
    await p.evaluate("document.querySelector('#game-objectives:not([hidden]) [data-objectives-hide]')?.click()");
    await delay(400);

    const mouse = (type, x, y, buttons) => p.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    const card = id => `#residents-panel [data-select-resident="red-0-habitant-${id}"]`;
    const center = selector => p.evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'nearest'});const r=el.getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];})()`);
    const find = condition => p.evaluate(`(()=>{const c=document.querySelector('#battlefield-3d canvas');const r=c.getBoundingClientRect();
      for(let y=r.top+12;y<r.bottom;y+=10)for(let x=r.left+12;x<r.right;x+=10){const top=document.elementFromPoint(x,y);if(top!==c)continue;
        const h=Eredita.Board3D.dropTargetAt(x,y);if(h&&(${condition}))return [x,y];}return null;})()`);
    async function slotPoint(playerId, lane, index) {
      const spot = await find(`h.playerId==='${playerId}'&&h.lane===${lane}&&h.kind==='slot'&&h.slotIndex===${index}`);
      assert.ok(spot, `Emplacement visible : ${playerId}, ${lane}, ${index}`);
      return spot;
    }
    async function groundPoint(playerId, lane, min, max) {
      const spot = await find(`h.playerId==='${playerId}'&&h.lane===${lane}&&h.kind==='ground'&&h.position>${min}&&h.position<${max}`);
      assert.ok(spot, `Sol visible : ${playerId}, ${lane}, ${min}–${max}`);
      return spot;
    }
    const resident = (id, lane = 0) => p.evaluate(`(()=>{const r=dragState.players.red.villages[${lane}].residents.find(r=>r.id==='red-0-habitant-${id}');return r?{mission:r.pendingMission||r.mission,profession:r.pendingProfession||r.profession,deployed:!!r.unitId}:null;})()`);
    const popup = () => p.evaluate("(()=>{const g=document.querySelector('.resident-drag');return g?{state:g.dataset.state,text:g.textContent}:null})()");
    async function drag(id, [x, y], { release = true } = {}) {
      const [sx, sy] = await center(typeof id === 'number' ? card(id) : id);
      await mouse('mouseMoved', sx, sy, 0); await mouse('mousePressed', sx, sy, 1);
      for (let step = 1; step <= 6; step += 1) await mouse('mouseMoved', sx + (x - sx) * step / 6, sy + (y - sy) * step / 6, 1);
      await delay(200);
      const shown = await popup();
      if (release) { await mouse('mouseReleased', x, y, 0); await delay(250); }
      return shown;
    }

    // Lâché sur le panneau lui-même : rien à faire, rien ne change.
    const panel = await center('#residents-panel .management-context');
    let shown = await drag(1, panel);
    assert.deepEqual([shown.state, /Glissez sur le plateau/.test(shown.text)], ['idle', true], `Popup sans cible : ${shown.text}`);
    assert.equal((await resident(1)).mission, 'disponible');

    // Tâches choisies selon le point du plateau.
    shown = await drag(1, await slotPoint('red', 0, 0));
    assert.match(shown.text, /Agriculture · Agriculteur/); assert.equal(shown.state, 'allowed');
    assert.deepEqual(await resident(1), { mission: 'agriculture', profession: 'agriculteur', deployed: false }, 'Champ de blé → Agriculture');
    shown = await drag(2, await slotPoint('red', 0, livestockSlot));
    assert.match(shown.text, /Élevage · Berger/);
    assert.deepEqual(await resident(2), { mission: 'elevage', profession: 'berger', deployed: false }, 'Élevage → Berger');
    shown = await drag(3, await groundPoint('red', 0, 10, 30));
    assert.match(shown.text, /Défense/);
    assert.deepEqual([(await resident(3)).mission, (await resident(3)).deployed], ['defense', true], 'Milieu du terrain → Défense');
    shown = await drag(4, await groundPoint('red', 0, 36, 45));
    assert.deepEqual([shown.state, /Chasse · Chasseur/.test(shown.text), /Artisanat requis/.test(shown.text)], ['refused', true, true], `Chasse sans Artisanat : ${shown.text}`);
    assert.equal((await resident(4)).mission, 'disponible', 'Un refus ne change rien');
    await p.evaluate("Eredita.Buildings.buildT1(dragState,'red',0,'artisanat')");
    shown = await drag(4, await groundPoint('red', 0, 36, 45));
    assert.deepEqual(await resident(4), { mission: 'chasse', profession: 'chasseur', deployed: false }, 'Vers la frontière → Chasse');
    shown = await drag(5, await slotPoint('blue', 0, 0));
    assert.match(shown.text, /Attaque · Ravageur/);
    assert.deepEqual(await resident(5), { mission: 'attaque', profession: 'ravageur', deployed: true }, 'Champ adverse → Ravageur');
    const ramparts = await find("h.playerId==='red'&&h.lane===0&&h.kind==='building'");
    assert.ok(ramparts, "Un bâtiment du village est visible");
    shown = await drag(1, ramparts);
    assert.match(shown.text, /Rendre disponible/);
    assert.equal((await resident(1)).mission, 'disponible', 'Propre village → Rendre disponible');
    shown = await drag(1, await groundPoint('blue', 0, 60, 85));
    assert.match(shown.text, /Attaque · Guerrier/);
    assert.deepEqual(await resident(1), { mission: 'attaque', profession: 'guerrier', deployed: true }, 'Camp adverse → Guerrier');

    // Autre colonne : refus, puis transfert avec Tacticien prêt, puis temps de recharge.
    shown = await drag(2, await groundPoint('red', 1, 10, 30));
    assert.deepEqual([shown.state, /Hors de la colonne du village 1/.test(shown.text)], ['refused', true], shown.text);
    assert.equal((await resident(2)).mission, 'elevage');
    await p.evaluate("dragState.players.red.competenceBonuses={...(dragState.players.red.competenceBonuses||{}),transferCooldown:30}");
    shown = await drag(2, await groundPoint('red', 1, 10, 30));
    assert.match(shown.text, /Rejoint le village 2 · Tacticien/);
    assert.equal(await resident(2), null, 'L’habitant a quitté le village 1');
    assert.deepEqual(await resident(2, 1), { mission: 'defense', profession: 'guerrier', deployed: true }, 'Transféré au village 2, en défense');
    shown = await drag(4, await groundPoint('red', 1, 10, 30));
    assert.match(shown.text, /Tacticien prêt dans \d+ s/, shown.text);
    assert.equal((await resident(4)).mission, 'chasse');

    // Échap annule sans ouvrir le menu ; un simple clic sélectionne toujours.
    shown = await drag(4, await groundPoint('red', 0, 10, 30), { release: false });
    assert.equal(shown.state, 'allowed');
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(150);
    const [ex, ey] = await groundPoint('red', 0, 10, 30); await mouse('mouseReleased', ex, ey, 0); await delay(200);
    assert.deepEqual([await popup(), (await resident(4)).mission, await p.evaluate("document.querySelector('#game-menu')?.hidden!==false")], [null, 'chasse', true], 'Échap annule');
    await p.click(card(3)); await delay(150);
    assert.equal(await p.evaluate(`document.querySelector('${card(3)}').getAttribute('aria-pressed')`), 'true', 'Le clic sélectionne');

    // Cultures et élevages : une option du panneau d’emplacement se lâche sur un emplacement.
    const slotState = (lane, index) => p.evaluate(`(()=>{const c=dragState.players.red.villages[${lane}].slots[${index}]?.content;return c?c.category+':'+c.type:null;})()`);
    const freeSlot = await p.evaluate("dragState.players.red.villages[0].slots.findIndex(slot=>slot.type==='free'&&!slot.content)");
    assert.ok(freeSlot > 0, 'Un emplacement libre reste');
    await p.click(`[data-select-slot="${freeSlot}"]`); await p.waitFor("!!document.querySelector('#slot-options [data-place-crop=\"ble\"]')");
    const gold = await p.evaluate('dragState.players.red.gold');
    shown = await drag('#slot-options [data-place-livestock="cochon"]', await slotPoint('blue', 0, 1));
    assert.deepEqual([shown.state, /Emplacement adverse/.test(shown.text)], ['refused', true], `Élevage chez l’adversaire : ${shown.text}`);
    shown = await drag('#slot-options [data-place-livestock="cochon"]', await slotPoint('red', 0, 0));
    assert.deepEqual([shown.state, /Emplacement déjà occupé/.test(shown.text)], ['refused', true], `Élevage sur un champ : ${shown.text}`);
    assert.equal(await slotState(0, 0), 'crop:ble', 'Un refus ne change rien');
    shown = await drag('#slot-options [data-place-crop="ble"]', await slotPoint('red', 0, freeSlot));
    assert.match(shown.text, new RegExp(`Blé · \\d+ or.*Planter · emplacement ${freeSlot + 1}`), shown.text);
    assert.equal(shown.state, 'allowed');
    assert.equal(await slotState(0, freeSlot), 'crop:ble', 'Blé planté par glisser-déposer');
    assert.equal(await p.evaluate('dragState.players.red.gold'), gold - 75, 'Même coût que le bouton');
    // La fenêtre « Premiers pas » couvre le village 2 : le joueur la ferme (elle n’est pas une cible).
    await p.evaluate("document.querySelector('#game-objectives:not([hidden]) [data-objectives-hide]')?.click()");
    // Les options de « Changer de culture » s’attrapent aussi.
    await p.click('#slot-options .crop-replant summary'); await p.waitFor("!!document.querySelector('#slot-options .crop-replant[open] [data-place-crop]')");
    const crop = await p.evaluate("document.querySelector('#slot-options [data-place-crop]').dataset.placeCrop");
    shown = await drag(`#slot-options [data-place-crop="${crop}"]`, await slotPoint('red', 1, 0));
    assert.match(shown.text, /Planter · emplacement 1 · village 2/, shown.text);
    assert.equal(await slotState(1, 0), `crop:${crop}`, 'Planté dans l’autre village');
    assert.equal(await p.evaluate('dragState.selectedVillage.lane'), 1, 'Le village visé devient le village sélectionné');
    await p.evaluate("Eredita.GameView.selectVillage('red',0)"); await delay(150);

    // Serponchju (1er décembre 2026) : dans sa région → Chasse sur lui ; dans la région adverse → Archer, lui d’abord.
    const spawnSerponchju = rolls => p.evaluate(`(()=>{const q=${JSON.stringify(rolls)};const a=Eredita.Serponchju.spawn(dragState,'fortune',()=>q.shift());a.rest=1e9;Eredita.UI.renderFrame(dragState);return a.id;})()`);
    const residentTarget = id => p.evaluate(`(()=>{const r=dragState.players.red.villages[0].residents.find(r=>r.id==='red-0-habitant-${id}');const u=r&&dragState.units.find(u=>u.id===r.unitId);return {resident:r?.serponchjuTarget??null,pending:r?.pendingSerponchju??null,unit:u?.serponchjuTarget??null};})()`);
    const ownSerp = await spawnSerponchju([0.1, 0.5, 0.2]), enemySerp = await spawnSerponchju([0.6, 0.5, 0.2]);
    await p.waitFor(`Eredita.Board3D.getXRContext().world.children.filter(o=>o.name==='serponchju'&&[${ownSerp},${enemySerp}].includes(o.userData.id)).length===2`);
    const serpCenter = id => p.evaluate(`(() => {
      const {THREE, world, camera, renderer}=Eredita.Board3D.getXRContext();
      const actor=world.children.find(o=>o.name==='serponchju'&&o.userData.id===${id});
      const center=actor.localToWorld(new THREE.Vector3(0,.1,0)).project(camera);
      const canvas=renderer.domElement, rect=canvas.getBoundingClientRect();
      const cx=rect.left+(center.x+1)*rect.width/2, cy=rect.top+(1-center.y)*rect.height/2;
      for (const dy of [0,-5,5,-12,12]) for (const dx of [0,-5,5,-12,12]) {
        const x=cx+dx,y=cy+dy;
        if (document.elementFromPoint(x,y)===canvas && Eredita.Board3D.serponchjuAt(x,y)===${id}) return [x,y];
      }
      return null;
    })()`);
    shown = await drag(4, await serpCenter(ownSerp), { release: false });
    await p.waitFor(`Eredita.Board3D.getXRContext().world.children.find(o=>o.name==='serponchju'&&o.userData.id===${ownSerp})
      ?.getObjectByName('serponchju-target-ring').visible`);
    { const [x, y] = await serpCenter(ownSerp); await mouse('mouseReleased', x, y, 0); await delay(250); }
    assert.deepEqual([shown.state, /Chasse · Serponchju/.test(shown.text)], ['allowed', true], `3D, Serponchju de sa région : ${shown.text}`);
    assert.deepEqual(await residentTarget(4), { resident: ownSerp, pending: null, unit: null }, 'Le chasseur vise ce Serponchju');
    shown = await drag(1, await serpCenter(enemySerp));
    assert.deepEqual([shown.state, /Attaque en Archer · Serponchju/.test(shown.text), /Puis le village adverse/.test(shown.text)], ['allowed', true, true], `3D, Serponchju adverse : ${shown.text}`);
    assert.deepEqual(await resident(1), { mission: 'attaque', profession: 'chasseur', deployed: true }, 'Guerrier → Archer');
    assert.deepEqual(await residentTarget(1), { resident: null, pending: enemySerp, unit: null }, 'Cible gardée pendant son retour au village');
    assert.ok(await p.evaluate("dragState.logs.some(line=>/attaque en Archer : le Serponchju, puis le village adverse/.test(line))"), 'Ordre noté dans le journal');
    await p.evaluate("dragState.serponchjus.length=0;Eredita.UI.renderFrame(dragState)");

    // Plateau 3D : les mêmes règles à partir du point visé dans la scène.
    const crop3d = await find("h.playerId==='red'&&h.lane===0&&h.kind==='slot'&&h.slotIndex===0");
    const middle3d = await find("h.playerId==='red'&&h.lane===0&&h.kind==='ground'&&h.position>10&&h.position<25");
    const enemy3d = await find("h.playerId==='blue'&&h.lane===0&&h.kind==='ground'&&h.position>60&&h.position<90");
    assert.ok(crop3d && middle3d && enemy3d, `Cibles 3D trouvées : ${JSON.stringify({ crop3d, middle3d, enemy3d })}`);
    shown = await drag(4, middle3d, { release: false });
    assert.match(shown.text, /Défense/, `3D, milieu du terrain : ${shown.text}`);
    for (let step = 1; step <= 4; step += 1) await mouse('mouseMoved', middle3d[0] + (crop3d[0] - middle3d[0]) * step / 4, middle3d[1] + (crop3d[1] - middle3d[1]) * step / 4, 1);
    await delay(200);
    assert.match((await popup()).text, /Agriculture · Agriculteur/, '3D, champ de blé');
    await mouse('mouseReleased', crop3d[0], crop3d[1], 0); await delay(250);
    assert.deepEqual(await resident(4), { mission: 'agriculture', profession: 'agriculteur', deployed: false }, '3D : champ → Agriculture');
    shown = await drag(3, enemy3d);
    assert.match(shown.text, /Attaque · Guerrier/, `3D, camp adverse : ${shown.text}`);
    assert.equal((await resident(3)).mission, 'attaque');

    // 3D : un élevage lâché sur un emplacement libre.
    const empty3d = await p.evaluate("dragState.players.red.villages[0].slots.findIndex(slot=>['free','animal'].includes(slot.type)&&!slot.content)");
    if (empty3d >= 0) {
      const spot = await find(`h.playerId==='red'&&h.lane===0&&h.kind==='slot'&&h.slotIndex===${empty3d}`);
      await p.click(`[data-select-slot="${empty3d}"]`); await p.waitFor("!!document.querySelector('#slot-options [data-place-livestock=\"vache\"]')");
      shown = await drag('#slot-options [data-place-livestock="vache"]', spot);
      assert.match(shown.text, new RegExp(`Installer · emplacement ${empty3d + 1}`), shown.text);
      assert.equal(await slotState(0, empty3d), 'livestock:vache', '3D : élevage installé');
    }

    // 3D : un habitant lâché sur un Serponchju de la région adverse part en Archer.
    const serp3d = await spawnSerponchju([0.6, 0.5, 0.2]);
    await p.waitFor(`Eredita.Board3D.getXRContext().world.children.some(o=>o.name==='serponchju'&&o.userData.id===${serp3d})`);
    await delay(300);
    const serpSpot = await serpCenter(serp3d);
    assert.ok(serpSpot, 'Serponchju visible sur le plateau 3D');
    shown = await drag(5, serpSpot);
    assert.match(shown.text, /Attaque en Archer · Serponchju/, `3D, Serponchju adverse : ${shown.text}`);
    assert.deepEqual(await resident(5), { mission: 'attaque', profession: 'chasseur', deployed: true }, '3D : Ravageur → Archer');

    // L’ordre passe par les commandes existantes : il apparaît dans le journal de la partie.
    assert.ok(await p.evaluate("dragState.logs.some(line=>/Tacticien/.test(line))"), 'Transfert noté dans le journal');
    assert.deepEqual(p.errors, [], 'Aucune erreur JavaScript');
    console.log('Glisser-déposer des habitants : champ, élevage, défense, chasse (refus puis Artisanat), champ adverse en Ravageur, camp adverse en Guerrier, retour au village, autre colonne refusée puis Tacticien et recharge, Échap, clic, cultures et élevages (pose, refus, autre village), Serponchju (Chasse ou Archer), plateau 3D validés.');
  } finally {
    if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
