"use strict";
const assert = require("node:assert/strict");
const { startStaticServer, startBrowser, delay } = require("../scripts/export-menu-gif.js");

async function run() {
  const site = await startStaticServer();
  let browser;
  try {
    browser = await startBrowser();
    const { page } = browser;
    const selector = id => '[data-id="' + id + '"] .frame';
    const measure = target => page.evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(target)});
      node.scrollIntoView({block:'nearest', inline:'nearest'});
      const rect = node.getBoundingClientRect();
      return { x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 };
    })()`);
    const move = async target => page.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...await measure(target) });
    const reload = async () => {
      await page.send("Page.reload");
      await page.waitFor("document.readyState === 'complete' && document.querySelectorAll('#tree .node').length === 64");
    };
    const setSave = save => page.evaluate(`localStorage.setItem('eredita-player-v5', ${JSON.stringify(JSON.stringify(save))})`);
    const getSave = () => page.evaluate("JSON.parse(localStorage.getItem('eredita-player-v5'))");
    const oldProfile = { neutral: 300, banks: [10, 300, 0, 0], levels: {}, equipped: [] };
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await page.send("Page.navigate", { url: site.url + "competences.html" });
    await page.waitFor("document.readyState === 'complete' && document.querySelectorAll('#tree .node').length === 64");
    await setSave(oldProfile);
    await reload();

    assert.equal(await page.evaluate("getComputedStyle(document.documentElement).userSelect"), "none");
    assert.equal(await page.evaluate(`["copy", "cut", "paste", "selectstart", "dragstart"].every(type =>
      !document.querySelector("h1").dispatchEvent(new Event(type, { bubbles: true, cancelable: true })))`), true);
    const title = await measure("h1");
    await page.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", buttons: 1, clickCount: 1, x: title.x - 70, y: title.y });
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", buttons: 1, x: title.x + 70, y: title.y });
    await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", clickCount: 1, x: title.x + 70, y: title.y });
    assert.equal(await page.evaluate("getSelection().toString()"), "");

    assert.equal(await page.evaluate("document.querySelectorAll('#wallet .dust-counter').length"), 5);
    assert.equal(await page.evaluate("document.querySelector('#panel')"), null);
    await move(selector("0-3"));
    await page.waitFor("document.querySelector('#skill-popup').classList.contains('is-visible')");
    assert.match(await page.evaluate("document.querySelector('.skill-requirement').textContent"), /au moins deux/);
    await page.click(selector("0-3"));
    assert.deepEqual(await getSave(), oldProfile);

    await page.click(selector("0-0"));
    assert.deepEqual((await getSave()).equipped, ["0-0"]);
    assert.equal((await getSave()).neutral, 285);
    assert.deepEqual((await getSave()).banks, [0, 300, 0, 0]);
    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 2);
    assert.equal(await page.evaluate(`(() => {
      const p = document.getElementById("skill-popup").getBoundingClientRect();
      const n = document.querySelector('[data-id="0-0"] .frame').getBoundingClientRect();
      return p.right <= n.left || p.left >= n.right || p.bottom <= n.top || p.top >= n.bottom;
    })()`), true, "la fiche ne recouvre pas la compétence survolée");
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 2, y: 2 });
    await delay(50);
    assert.equal(await page.evaluate("document.querySelector('#skill-popup').classList.contains('is-visible')"), false);
    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 3);
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('[data-id=\"0-0\"] .primary-star')).visibility"), "visible");
    assert.match(await page.evaluate("document.getElementById('skill-popup').textContent"), /Niveau maximum/);
    assert.match(await page.evaluate("document.querySelector('[data-action=downgrade]').textContent"), /\+75/);
    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 3);
    assert.equal((await getSave()).neutral, 160);

    const rightClick = async target => {
      const point = await measure(target);
      await page.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "right", buttons: 2, clickCount: 1, ...point });
      await page.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "right", clickCount: 1, ...point });
    };
    await rightClick(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 2);
    assert.deepEqual((await getSave()).equipped, ["0-0"]);
    assert.deepEqual((await getSave()).banks, [75, 300, 0, 0]);
    assert.equal(await page.evaluate("document.querySelector('#wallet .dust-counter strong').textContent"), "75");
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('[data-id=\"0-0\"] .halo')).visibility"), "visible");
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('[data-id=\"0-0\"] .secondary-star')).visibility"), "hidden");
    await rightClick(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 1);
    assert.deepEqual((await getSave()).banks, [125, 300, 0, 0]);
    await rightClick(selector("0-0"));
    await rightClick(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], undefined);
    assert.deepEqual((await getSave()).equipped, []);
    assert.equal((await getSave()).neutral, 160);
    assert.deepEqual((await getSave()).banks, [150, 300, 0, 0]);
    assert.equal(await page.evaluate("getComputedStyle(document.querySelector('[data-id=\"0-0\"] .halo')).visibility"), "hidden");
    assert.equal(await page.evaluate(`document.body.dispatchEvent(new MouseEvent("contextmenu", { bubbles:true, cancelable:true }))`), true);
    await page.click(selector("0-0"));
    assert.deepEqual((await getSave()).equipped, ["0-0"]);

    await move(selector("0-11"));
    assert.equal(await page.evaluate("document.querySelectorAll('.evolution-row').length"), 2);
    await reload();
    assert.match(await page.evaluate("document.getElementById('equipped-count').textContent"), /1\/32/);
    assert.equal(await page.evaluate("document.querySelector('#wallet .dust-counter strong').textContent"), "125");

    const levels = Object.fromEntries(
      [0, 1].flatMap(branch => Array.from({ length: 16 }, (_, i) => [branch + "-" + i, 1]))
    );
    await setSave({ neutral: 75, banks: [0, 0, 0, 0], levels: { ...levels, "2-1": 1 }, equipped: Object.keys(levels) });
    await reload();
    await page.click(selector("2-0"));
    assert.equal((await getSave()).levels["2-0"], undefined);
    assert.equal((await getSave()).equipped.length, 32);
    assert.match(await page.evaluate("document.getElementById('skill-popup').textContent"), /32\/32 places occupées/);
    await page.click(selector("2-1"));
    assert.equal((await getSave()).levels["2-1"], 1);
    assert.equal((await getSave()).neutral, 75);
    assert.equal(await page.evaluate("document.querySelector('.popup-actions [data-action=\"equip\"]')"), null);
    assert.equal(await page.evaluate("document.querySelector('.popup-actions [data-action=\"buy\"]')"), null);

    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 2);
    assert.equal((await getSave()).equipped.length, 32);
    // Retirer 1-0 retire aussi en cascade 1-15, qui exige les 15 autres compétences de la branche.
    const capstoneRefund = await page.evaluate(`competenceSkills.find(s => s.id === "1-15").prices[0]`);
    await rightClick(selector("1-0"));
    assert.equal((await getSave()).levels["1-15"], undefined);
    assert.equal((await getSave()).equipped.length, 30);
    assert.deepEqual((await getSave()).banks, [0, 25 + capstoneRefund, 0, 0]);
    await page.click(selector("2-0"));
    assert.equal((await getSave()).levels["2-0"], 1);
    assert.ok((await getSave()).equipped.includes("2-0"));
    assert.equal((await getSave()).equipped.length, 31);
    assert.equal((await getSave()).neutral, 0);
    assert.deepEqual((await getSave()).banks, [0, 25 + capstoneRefund, 0, 0]);

    // Retrait en cascade : sans 0-0, la grande 0-3 n'a plus deux petites compétences,
    // puis 0-4 perd la grande compétence précédente. 0-1 reste, son chemin est valide.
    await setSave({ neutral: 0, banks: [0, 0, 0, 0], levels: { "0-0": 1, "0-1": 1, "0-3": 1, "0-4": 2 },
      equipped: ["0-0", "0-1", "0-3", "0-4"] });
    await reload();
    await rightClick(selector("0-0"));
    assert.deepEqual((await getSave()).levels, { "0-1": 1 });
    assert.deepEqual((await getSave()).equipped, ["0-1"]);
    assert.equal((await getSave()).banks[0], await page.evaluate(`(() => {
      const p = id => competenceSkills.find(s => s.id === id).prices;
      return p("0-0")[0] + p("0-3")[0] + p("0-4")[0] + p("0-4")[1];
    })()`));

    await setSave({ neutral: 50, banks: [0, 0, 0, 0], equipped: [], levels: { "0-0": 1 } });
    await reload();
    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], 2);
    assert.deepEqual((await getSave()).equipped, ["0-0"]);
    assert.equal((await getSave()).neutral, 0);

    await setSave({ neutral: 0, banks: [0, 100, 0, 0], equipped: [], levels: {} });
    await reload();
    await page.click(selector("0-0"));
    assert.equal((await getSave()).levels["0-0"], undefined);
    assert.match(await page.evaluate("document.getElementById('skill-popup').textContent"), /Poussière insuffisante/);

    await setSave({ neutral: 50, banks: [25, 0, 0, 0], equipped: [], levels: {} });
    await reload();
    await page.evaluate(`document.querySelector('[data-id="0-0"]').focus()`);
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
    assert.equal(await page.evaluate("document.activeElement.dataset.action"), "buy");
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    assert.equal(await page.evaluate("document.getElementById('skill-popup').inert"), true);

    await page.send("Emulation.setTouchEmulationEnabled", { enabled: true });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 650, deviceScaleFactor: 1, mobile: true });
    await reload();
    const tap = async target => {
      const center = await measure(target);
      await page.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [center] });
      await page.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    };
    await tap(selector("0-0"));
    await page.waitFor("document.querySelector('#skill-popup').classList.contains('is-visible')");
    assert.equal((await getSave()).levels["0-0"], undefined);
    assert.ok(await page.evaluate(`(() => {
      const p = document.getElementById("skill-popup").getBoundingClientRect();
      return p.left >= 0 && p.top >= 0 && p.right <= innerWidth && p.bottom <= innerHeight;
    })()`));
    await tap('.popup-actions [data-action="buy"]');
    assert.deepEqual((await getSave()).equipped, ["0-0"]);
    assert.deepEqual((await getSave()).banks, [0, 0, 0, 0]);
    await tap('.popup-actions [data-action="downgrade"]');
    assert.equal((await getSave()).levels["0-0"], undefined);
    assert.deepEqual((await getSave()).equipped, []);
    assert.equal((await getSave()).neutral, 50);
    assert.deepEqual((await getSave()).banks, [25, 0, 0, 0]);

    await setSave({ equipped: ["1-1"], levels: { "1-1": 2, "0-1": 3 } });
    await page.send("Emulation.setTouchEmulationEnabled", { enabled: false });
    await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await page.send("Page.navigate", { url: site.url + "?intro=0" });
    await page.waitFor("!!window.Eredita?.GameView?.getState()");
    assert.equal(await page.evaluate(`document.querySelector("#room-code").dispatchEvent(
      new Event("paste", { bubbles: true, cancelable: true }))`), true);
    await page.click('[data-menu-screen="play"]');
    await page.click("#training-button");
    await page.click('[data-setup-action="keep"][data-player="red"]');
    await page.click("#start-game");
    await page.waitFor("Eredita.GameView.getState().phase === 'running'");
    assert.deepEqual(await page.evaluate(`(() => {
      const state = Eredita.GameView.getState();
      const { red, blue } = state.players;
      return [red.villages[0].maxHp - Eredita.Config.village.T1.hp,
        blue.villages[0].maxHp - Eredita.Config.village.T1.hp,
        red.competenceBonuses.residentHp ?? 0];
    })()`), [75, 0, 0]);

    assert.deepEqual(page.errors, []);
    assert.deepEqual(page.badResponses, []);
    console.log("Compétences : popup, souris, clavier, tactile, réserve, niveaux, limite 32 et sauvegarde validés.");
  } finally {
    await browser?.close();
    site.server.close();
  }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
