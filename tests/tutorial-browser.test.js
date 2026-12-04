"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const port = 9334;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "eredita-tutorial-"));
const browser = spawn(chrome, ["--headless=new", "--no-first-run", "--mute-audio", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run() {
  let page;
  for (let attempt = 0; attempt < 60 && !page; attempt += 1) {
    try { page = (await fetch(`http://127.0.0.1:${port}/json/list`).then((response) => response.json())).find((entry) => entry.type === "page"); } catch (_) { await delay(100); }
  }
  assert.ok(page, "Chrome doit démarrer");
  const socket = new WebSocket(page.webSocketDebuggerUrl);
  const pending = new Map();
  let id = 0;
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !pending.has(message.id)) return;
    const promise = pending.get(message.id); pending.delete(message.id);
    message.error ? promise.reject(new Error(message.error.message)) : promise.resolve(message.result);
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => { const messageId = ++id; pending.set(messageId, { resolve, reject }); socket.send(JSON.stringify({ id: messageId, method, params })); });
  const evaluate = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
  async function waitFor(expression, timeout = 15000) { for (let i = 0; i < Math.ceil(timeout / 100); i += 1) { if (await evaluate(expression)) return; await delay(100); } const debug = await evaluate("Eredita.Tutorial?.debug"); throw new Error(`Condition non atteinte: ${expression}\n${JSON.stringify(debug)}`); }
  async function click(selector) { const result = await evaluate(`(() => { const el=document.querySelector(${JSON.stringify(selector)}); if(!el) return false; el.click(); return true; })()`); assert.equal(result, true, selector); await delay(80); }
  async function dialogue(manual) { await click("#tutorial-dialog"); if (manual) await click("#tutorial-dialog"); else await delay(750); }
  async function clickField(index) {
    const point = await evaluate(`(() => {
      const {THREE, camera, renderer, terrainGroup}=Eredita.Board3D.getXRContext();
      const region=terrainGroup.children.find(o=>o.userData.playerId==='red'&&o.userData.lane===0);
      const marker=region.children.find(o=>o.userData.xrTarget?.slotIndex===${index});
      const projected=marker.getWorldPosition(new THREE.Vector3()).project(camera), canvas=renderer.domElement;
      const rect=canvas.getBoundingClientRect();
      const cx=rect.left+(projected.x+1)*rect.width/2, cy=rect.top+(1-projected.y)*rect.height/2;
      for (const dy of [0,-5,5,-12,12]) for (const dx of [0,-5,5,-12,12]) {
        const x=cx+dx, y=cy+dy;
        if (document.elementFromPoint(x,y)===canvas && Eredita.Tutorial.highlightField(Eredita.Board3D.dropTargetAt(x,y)) &&
          Eredita.Board3D.dropTargetAt(x,y).slotIndex===${index}) return {x,y};
      }
      return null;
    })()`);
    assert.ok(point, `Le champ ${index + 1} est cliquable sur le plateau 3D`);
    for (const type of ["mousePressed", "mouseReleased"]) {
      await send("Input.dispatchMouseEvent", { type, button: "left", clickCount: 1, ...point });
    }
    await waitFor(`Eredita.GameView.getState().players.red.villages[0].slots[${index}].content?.type==='ble'`);
  }

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const url = (process.env.EREDITA_TEST_URL || "http://127.0.0.1:8765/") + "?intro=0&quality=low";
  await send("Page.navigate", { url });
  await waitFor("document.readyState === 'complete'");
  // Accès au tutoriel depuis l’armurerie (l’Étoile du destin occupe sa place dans le menu principal).
  await click('[data-menu-screen="play"]');
  await click('.play-lobby [data-menu-screen="tutorial"]');
  await waitFor("Eredita.Tutorial.dialogueActive");
  // Tutoriel à deux camps (3 décembre 2026) : Plaine + Littoral de chaque côté, le narrateur dit la réplique.
  assert.equal(await evaluate("Eredita.Tutorial.format"), "simplified");
  assert.deepEqual(await evaluate("['red','blue'].map(id => Eredita.GameView.getState().players[id].villages.map(v => v.biome).join('+'))"), ["plaine+littoral", "plaine+littoral"]);
  assert.equal(await evaluate("Eredita.Narrator.line?.id"), "tutorial:choixTerritoire");
  assert.equal(await evaluate("Eredita.Narrator.line?.gesture"), "salue");
  await waitFor("Eredita.Tutorial.narratorPortrait?.loaded && Eredita.Tutorial.narratorPortrait.drawn > 0", 30000);
  for (let count = 0; count < 3; count += 1) await dialogue(true);
  await waitFor("Eredita.Tutorial.stage === 'exchange'");
  // Le terrain de départ (Plaine) ne s’échange pas : seul le Littoral devient Montagne.
  await click('[data-biome-choice][data-player="red"][data-lane="0"]');
  assert.deepEqual(await evaluate("Eredita.GameView.getState().players.red.setupSelection"), []);
  await click('[data-biome-choice][data-player="red"][data-lane="1"]');
  await click('[data-setup-action="exchange"][data-player="red"]');
  assert.equal(await evaluate("Eredita.GameView.getState().players.red.villages.map(v => v.biome).join('+')"), "plaine+montagne");
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'launch'");
  await click("#start-game");
  await dialogue(false);
  // « Deux villages » désigne les villages des deux camps.
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:deuxVillages'", 30000);
  assert.equal(await evaluate("['red','blue'].every(id => Eredita.GameView.getState().players[id].villages.every(v => Eredita.Tutorial.highlightVillage(v)))"), true);
  for (const id of ["deuxVillages", "objectif", "attaqueHabitants", "preparation"]) {
    await waitFor(`Eredita.Narrator.line?.id === 'tutorial:${id}'`);
    await dialogue(true);
  }
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'fields'");
  // Vraie phase de préparation, sans compte à rebours : elle ne s’écoule pas et l’horloge n’affiche aucun chiffre.
  const preparation = await evaluate("(() => { const s = Eredita.GameView.getState(); return { remaining: s.preparationRemaining, held: s.tutorial.holdPreparation, clock: document.querySelector('#game-clock')?.textContent } })()");
  assert.equal(preparation.held, true);
  assert.equal(preparation.remaining, await evaluate("Eredita.Config.preparation.duration"));
  assert.match(preparation.clock, /∞/);
  assert.match(await evaluate("document.querySelector('.board-clock')?.textContent"), /Préparation/);
  await waitFor("Eredita.Board3D.ready && Eredita.Tutorial.placingFields");
  assert.equal(await evaluate("document.querySelector('#board-columns, #units-layer')"), null);
  for (let index = 0; index < 4; index += 1) await clickField(index);
  await waitFor("Eredita.Tutorial.dialogueActive");
  assert.equal(await evaluate("Eredita.Tutorial.stage"), "fields");
  assert.equal(await evaluate("Eredita.GameView.getState().players.red.villages[0].slots.every(slot => slot.content?.type === 'ble')"), true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'harvest'");
  await click('#residents-panel [data-select-resident][data-resident-state="disponible"]');
  await click('#residents-panel [data-resident-mission="agriculture"]');
  // La boutique est présentée 2 s après l’ordre de récolte, puis les bâtiments et la Bergerie.
  assert.equal(await evaluate("Eredita.Tutorial.stage"), "shopDelay");
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:boutique'", 8000);
  await dialogue(true);
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:batiments'");
  await dialogue(true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'buildBergerie'");
  assert.equal(await evaluate("Eredita.GameView.getState().preparationRemaining > 0"), true);
  await click('#owned-buildings [data-build="bergerie"]');
  // Le métier Agriculteur vient avec la tâche (plus d’étape « métier ») ; l’attaque ennemie suit 5 s plus tard.
  await dialogue(false);
  assert.equal(await evaluate("Eredita.GameView.getState().players.red.villages[0].residents.some(r => r.mission === 'agriculture' && r.profession === 'agriculteur')"), true);
  await waitFor("Eredita.Tutorial.stage === 'alert' && Eredita.Tutorial.dialogueActive", 20000);
  // L’attaque ennemie termine la préparation.
  assert.deepEqual(await evaluate("(() => { const s = Eredita.GameView.getState(); return [s.preparationRemaining, s.tutorial.holdPreparation]; })()"), [0, false]);
  await dialogue(true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'defend'");
  await click('#residents-panel .resident-card.tutorial-highlight');
  await click('#residents-panel [data-resident-mission="attaque"]');
  await waitFor("Eredita.Tutorial.stage === 'counterDialogue'", 40000);
  await dialogue(true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'buildArtisanat'");
  await click('#owned-buildings [data-build="artisanat"]');
  // « Tous guerriers » puis « Attaque générale » s’enchaînent seules.
  await dialogue(false);
  await waitFor("Eredita.Tutorial.dialogueActive");
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'generalAttack'", 20000);
  // Le cristal des légendes reste caché jusqu’à la réplique du narrateur.
  assert.equal(await evaluate("document.querySelector('.mythology-match-widget')"), null);
  await click('#residents-panel [data-assign-all="attaque"]');
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:legendes'");
  assert.equal(await evaluate("Eredita.Narrator.line.gesture"), "presente");
  await dialogue(true);
  await waitFor("Eredita.Tutorial.stage === 'legendChoice' && Boolean(Eredita.MythologySession.pendingOffer())");
  assert.deepEqual(await evaluate("Eredita.MythologySession.pendingOffer().legendIds"), ["u-magu", "i-signadori"]);
  // Le cristal reste cliquable pendant l’étape guidée.
  await waitFor("document.querySelector('.mythology-match-widget .mythology-crystal-stage')");
  assert.notEqual(await evaluate("getComputedStyle(document.querySelector('.mythology-match-widget .mythology-crystal-stage')).pointerEvents"), "none");
  assert.equal(await evaluate("getComputedStyle(document.querySelector('.mythology-match-close')).pointerEvents"), "auto");
  // Casque : la fenêtre « Légendes » et la carte A Signadora sont désignées, pas U Magu.
  assert.deepEqual(await evaluate("[{ type: 'open', name: 'legends' }, { type: 'legend-select', legendId: 'i-signadori' }, { type: 'legend-select', legendId: 'u-magu' }].map(Eredita.Tutorial.xrHint)"), [true, true, false]);
  // U Magu est refusée : le narrateur conseille A Signadora.
  assert.equal(await evaluate("Eredita.MythologySession.chooseLegend('u-magu')"), false);
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:conseilSignadora'");
  await dialogue(false);
  await waitFor("!Eredita.Tutorial.dialogueActive");
  assert.equal(await evaluate("Eredita.MythologySession.chooseLegend('i-signadori')"), true);
  assert.equal(await evaluate("Eredita.Tutorial.stage"), "destroyVillage");
  assert.deepEqual(await evaluate("Eredita.MythologySession.usable().map(item => item.legendId)"), ["i-signadori"]);
  await waitFor("Eredita.Tutorial.stage === 'firstVillageDialogue'", 45000);
  await dialogue(true);
  await waitFor("Eredita.Tutorial.freePlay");
  // Jeu libre : choisir la Montagne déclenche la dernière précision sur les terrains particuliers.
  await evaluate("Eredita.GameView.selectVillage('red', 1)");
  await waitFor("Eredita.Tutorial.dialogueActive && Eredita.Narrator.line?.id === 'tutorial:dernierePrecision'");
  await dialogue(false);
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:montagne'");
  assert.equal(await evaluate("Eredita.Tutorial.highlightVillage(Eredita.GameView.getState().players.red.villages[1])"), true);
  await dialogue(true);
  await waitFor("Eredita.Narrator.line?.id === 'tutorial:littoral'");
  assert.equal(await evaluate("Eredita.Tutorial.highlightVillage(Eredita.GameView.getState().players.blue.villages[1])"), true);
  await dialogue(false);
  await waitFor("!Eredita.Tutorial.dialogueActive && !Eredita.GameView.getState().paused");
  // A Strega : à la moitié des PV du 2e village adverse, la Montagne du joueur est maudite et le jeu ralentit,
  // puis s’arrête (délai raccourci pour le test) tant qu’A Signadora n’est pas utilisée.
  await evaluate("(() => { Eredita.Config.tutorial.curseFreezeDelay = 0.5; const v = Eredita.GameView.getState().players.blue.villages[1]; v.hp = Math.floor(v.maxHp * 0.45); })()");
  await waitFor("Eredita.Tutorial.stage === 'curse' && Eredita.Narrator.line?.id === 'tutorial:malediction'");
  assert.equal(await evaluate("(() => { const s = Eredita.GameView.getState(); return s.players.red.villages[1].curseUntil > s.elapsed; })()"), true);
  assert.equal(await evaluate("Eredita.Tutorial.timeScale"), await evaluate("Eredita.Config.tutorial.curseTimeScale"));
  await dialogue(false);
  await waitFor("Eredita.Tutorial.timeScale === 0", 20000);
  const frozenAt = await evaluate("Eredita.GameView.getState().elapsed");
  await delay(400);
  assert.equal(await evaluate("Eredita.GameView.getState().elapsed"), frozenAt);
  await waitFor(`document.querySelector('#mythology-stock [data-legend-id="i-signadori"]')?.classList.contains('tutorial-highlight')`);
  assert.equal(await evaluate("Eredita.Tutorial.xrHint({ type: 'legend-use', legendId: 'i-signadori' })"), true);
  await click('#mythology-stock [data-legend-id="i-signadori"]');
  assert.equal(await evaluate("Eredita.MythologySession.getTargeting()?.legendId"), "i-signadori");
  assert.equal(await evaluate("Eredita.MythologySession.targetRegion('red', 0)"), true);
  await waitFor("Eredita.Tutorial.stage === 'freePlay' && Eredita.Tutorial.timeScale === 1");
  assert.equal(await evaluate("Eredita.GameView.getState().players.red.villages[1].curseUntil"), 0);
  await send("Page.navigate", { url });
  await waitFor("document.readyState === 'complete'");
  await click('[data-menu-screen="play"]');
  await click("#training-button");
  await waitFor("document.querySelector('#setup-screen').hidden === false");
  assert.equal(await evaluate("Eredita.Tutorial.active"), false);
  assert.equal(await evaluate("document.body.classList.contains('tutorial-guided')"), false);
  socket.close();
}

run().then(() => { browser.kill(); console.log("Tutoriel navigateur : parcours dirigé complet et déverrouillage validés."); }).catch((error) => { browser.kill(); console.error(error); process.exitCode = 1; });
