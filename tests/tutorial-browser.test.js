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
  for (let count = 0; count < 3; count += 1) await dialogue(true);
  await waitFor("Eredita.Tutorial.stage === 'exchange'");
  await click('[data-biome-choice][data-player="red"][data-lane="1"]');
  await click('[data-biome-choice][data-player="red"][data-lane="2"]');
  await click('[data-setup-action="exchange"][data-player="red"]');
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'launch'");
  await click("#start-game");
  await dialogue(false);
  for (let count = 0; count < 4; count += 1) await dialogue(true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'fields'");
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
  await waitFor("Eredita.Tutorial.dialogueActive");
  await dialogue(true);
  await dialogue(false);
  await waitFor("Eredita.Tutorial.stage === 'buildBergerie'");
  await click('#owned-buildings [data-build="bergerie"]');
  // Le métier Agriculteur vient avec la tâche (plus d’étape « métier ») ; l’attaque ennemie suit 5 s plus tard.
  await dialogue(false);
  assert.equal(await evaluate("Eredita.GameView.getState().players.red.villages[0].residents.some(r => r.mission === 'agriculture' && r.profession === 'agriculteur')"), true);
  await waitFor("Eredita.Tutorial.stage === 'alert' && Eredita.Tutorial.dialogueActive", 20000);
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
  await click('#residents-panel [data-assign-all="attaque"]');
  await waitFor("Eredita.Tutorial.stage === 'firstVillageDialogue'", 45000);
  await dialogue(true);
  await waitFor("Eredita.Tutorial.freePlay");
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
