"use strict";

const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { once } = require("node:events");
const fs = require("node:fs");
const net = require("node:net");
const os = require("node:os");
const path = require("node:path");
const { startBrowser } = require("../scripts/export-menu-gif.js");

const password = "a";
const username = "Petru";

async function availablePort() {
  const server = net.createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  return port;
}

async function startServer(port, directory) {
  const child = spawn(process.execPath, ["server.js"], {
    env: { ...process.env, PORT: String(port), EREDITA_DATA_DIR: directory },
    stdio: ["ignore", "pipe", "inherit"]
  });
  try { await once(child.stdout, "data", { signal: AbortSignal.timeout(6000) }); }
  catch (error) { child.kill(); throw error; }
  return child;
}

async function stopServer(server) {
  if (!server || server.exitCode !== null || server.signalCode !== null) return;
  const exited = once(server, "exit");
  server.kill();
  await exited;
}

async function openMenu(page, url) {
  await page.send("Page.navigate", { url: url + "?intro=0" });
  await page.waitFor("document.readyState === 'complete' && !!window.Eredita?.StarProfile");
}

async function openForm(page, create) {
  await page.click("#account-open");
  await page.waitFor("document.querySelector('#account-dialog').open && !document.querySelector('#account-form').hidden");
  if (create) await page.click("#account-mode");
}

async function submit(page, playerName, chosenPassword = password) {
  await page.evaluate(`(() => {
    document.getElementById("account-username").value = ${JSON.stringify(playerName)};
    document.getElementById("account-password").value = ${JSON.stringify(chosenPassword)};
  })()`);
  await page.click("#account-submit");
  await page.waitFor("!document.querySelector('#account-dialog').open && !!Eredita.PlayerAccount.current()");
}

async function run() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "eredita-test-accounts-"));
  const port = await availablePort();
  const url = `http://127.0.0.1:${port}/`;
  let server, first, second;
  async function api(route, method = "GET", data, cookie, origin) {
    const response = await fetch(url + "api/player/" + route, {
      method, body: data === undefined ? undefined : JSON.stringify(data),
      headers: { ...(data === undefined ? {} : { "Content-Type": "application/json" }), ...(cookie ? { Cookie: cookie } : {}),
        ...(origin ? { Origin: origin } : {}) }
    });
    return { status: response.status, cookie: response.headers.get("set-cookie"), body: await response.json() };
  }
  try {
    server = await startServer(port, directory);
    first = await startBrowser();
    const page = first.page;
    await openMenu(page, url);
    assert.equal(await page.evaluate("document.getElementById('account-open').innerText.trim()"), "Se connecter");
    const guest = { levels: { "0-0": 1 }, equipped: ["0-0"], neutral: 800, banks: [0, 0, 0, 0],
      destinyStars: { count: 7 }, legendCollection: { "lion-roccapina": 2, "u-stregu": 3 } };
    await page.evaluate(`localStorage.setItem(Eredita.CompetenceProfile.saveKey, ${JSON.stringify(JSON.stringify(guest))})`);
    await openForm(page, true);
    assert.equal(await page.evaluate("document.getElementById('account-password').matches('[minlength], [maxlength]')"), false);
    await page.click("#account-import");
    await submit(page, username);
    assert.equal(await page.evaluate("document.getElementById('account-open').innerText.trim()"), username);
    assert.equal(await page.evaluate("Eredita.StarProfile.snapshot().collection['lion-roccapina']"), 2);
    assert.equal(await page.evaluate("Eredita.StarProfile.grant('test-account-star')"), 1);
    const earned = await page.evaluate(`(() => {
      const { StarProfile, StarOpeningCore, CompetenceProfile, Mythology } = Eredita;
      const config = StarProfile.config();
      const legendIds = Mythology.all.map(legend => legend.id);
      const owned = StarProfile.snapshot().collection;
      for (let seed = 0; seed < 10000; seed++) {
        const opening = StarOpeningCore.createOpening(config, { id: 'mythic-account-test', seed });
        const rolled = StarOpeningCore.resolveClick(opening, config, { legendIds }).opening;
        if (!rolled.mythic || owned[rolled.legendId]) continue;
        const save = CompetenceProfile.read();
        save.destinyStars.count -= 1;
        save.destinyStars.active = opening;
        if (!CompetenceProfile.write(save)) throw new Error('Impossible de préparer le tirage');
        const result = StarProfile.click().opening.result;
        StarProfile.acknowledge();
        return { id: result.legend.id, copies: result.legend.after.copies, dust: result.dust };
      }
      throw new Error('Aucun tirage déterministe de nouvelle légende trouvé');
    })()`);
    assert.equal(earned.copies, 1);
    await page.click('[data-menu-screen="competences"]');
    await page.waitFor("location.pathname === '/competences.html' && !!document.querySelector('[data-id=\"0-0\"][data-level=\"1\"]')");
    await page.click('[data-id="0-0"] .frame');
    await page.waitFor("!!document.querySelector('[data-id=\"0-0\"][data-level=\"2\"]') && Eredita.PlayerAccount.status().status === 'synced'");

    await stopServer(server);
    await page.click('[data-id="0-0"] .frame');
    await page.waitFor("!!document.querySelector('[data-id=\"0-0\"][data-level=\"3\"]') && Eredita.PlayerAccount.status().status === 'offline'");
    server = await startServer(port, directory);
    await page.evaluate("window.dispatchEvent(new Event('online'))");
    await page.waitFor("Eredita.PlayerAccount.status().status === 'synced'");

    const auth = await api("login", "POST", { username: "petru", password });
    assert.equal(auth.status, 200);
    assert.match(auth.cookie, /HttpOnly; SameSite=Strict/);
    const cookie = auth.cookie.split(";")[0];
    assert.equal(auth.body.profile.levels["0-0"], 3);
    assert.equal(auth.body.profile.neutral, 675 + earned.dust);
    assert.equal(auth.body.profile.destinyStars.count, 7);
    assert.equal(auth.body.profile.legendCollection["lion-roccapina"], 2);
    assert.equal(auth.body.profile.legendCollection["u-stregu"], 3);
    assert.equal(auth.body.profile.legendCollection[earned.id], 1);
    assert.equal(auth.body.profile.destinyStars.history[0].result.legend.id, earned.id);
    assert.equal((await api("login", "POST", { username, password: "Ce mot de passe est faux" })).status, 401);
    assert.equal((await api("register", "POST", { username: "PETRU", password })).status, 409);
    assert.equal((await api("logout", "POST", { accountId: auth.body.account.id }, cookie, "https://example.com")).status, 403);
    const playerFile = path.join(directory, "players", fs.readdirSync(path.join(directory, "players"))[0]);
    const stored = JSON.parse(fs.readFileSync(playerFile, "utf8"));
    assert.equal(stored.password, undefined);
    assert.match(stored.passwordHash, /^[a-f0-9]{128}$/);
    assert.equal(stored.profile.destinyStars.count, 7);

    await stopServer(server);
    server = await startServer(port, directory);
    assert.equal((await api("session", "GET", undefined, cookie)).body.profile.levels["0-0"], 3);
    assert.equal((await api("session")).body.account, null);
    second = await startBrowser();
    const other = second.page;
    await other.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await openMenu(other, url);
    assert.ok(await other.evaluate(`(() => {
      const {top, left, right} = document.getElementById("account-open").getBoundingClientRect();
      return top < 45 && left > window.innerWidth / 2 && right <= window.innerWidth;
    })()`));
    await openForm(other, false);
    await submit(other, username);
    assert.equal(await other.evaluate("Eredita.CompetenceProfile.read().levels['0-0']"), 3);
    assert.equal(await other.evaluate("document.querySelector('[data-destiny-count]').textContent"), "7");
    assert.equal(await other.evaluate("Eredita.StarProfile.snapshot().collection['lion-roccapina']"), 2);
    await openMenu(page, url);
    await page.click('[data-menu-screen="legends"]');
    const lionBookTitle = "document.querySelector('.legend-book[data-legend-id=lion-roccapina]')?.title";
    await page.waitFor(`${lionBookTitle}?.endsWith('niveau 2')`);
    await other.evaluate(`localStorage.setItem(Eredita.CompetenceProfile.saveKey,
      JSON.stringify({ neutral: 10000, legendCollection: { "lion-roccapina": 5 } }))`);
    await other.click("#account-open");
    await other.click("#account-import-legends");
    await other.waitFor("Eredita.PlayerAccount.status().status === 'synced' && document.querySelector('#account-import-legends').hidden");
    const imported = (await api("session", "GET", undefined, cookie)).body;
    assert.equal(imported.profile.legendCollection["lion-roccapina"], 5);
    assert.equal(imported.profile.legendCollection[earned.id], 1);
    assert.equal(imported.profile.neutral, 675 + earned.dust);
    await page.evaluate("window.dispatchEvent(new Event('focus'))");
    await page.waitFor(`${lionBookTitle}?.endsWith('niveau 3')`);
    await other.click("#account-close");
    await other.click('[data-menu-screen="legends"]');
    const earnedBook = `.legend-book[data-legend-id="${earned.id}"].is-owned`;
    await other.waitFor(`!!document.querySelector(${JSON.stringify(earnedBook)})`);
    const toBuy = await other.evaluate("Eredita.Mythology.all.filter(({id}) => !Eredita.StarProfile.legendStatus(id).owned).slice(0, 2).map(({id}) => id)");
    await other.click(`.legend-book[data-legend-id="${toBuy[0]}"]`);
    await other.waitFor("document.querySelector('.legend-reader').dataset.state === 'open'");
    assert.match(await other.evaluate("document.querySelector('.legend-purchase-button').textContent"), /500 poussières/);
    await other.click(".legend-purchase-button");
    await other.waitFor("Eredita.PlayerAccount.status().status === 'synced' && document.querySelector('.legend-purchase').hidden");
    assert.match(await other.evaluate("document.querySelector('.legend-collection-status').textContent"), /Niveau 1/);
    const afterPurchase = (await api("session", "GET", undefined, cookie)).body;
    assert.equal(afterPurchase.profile.neutral, imported.profile.neutral - 500);
    assert.equal(afterPurchase.profile.legendCollection[toBuy[0]], 1);
    await other.click(".legend-reader-close");
    await other.click(`.legend-book[data-legend-id="${toBuy[1]}"]`);
    await other.waitFor("document.querySelector('.legend-reader').dataset.state === 'open'");
    assert.equal(await other.evaluate("document.querySelector('.legend-purchase-button').disabled"), true);
    assert.match(await other.evaluate("document.querySelector('.legend-purchase-balance').textContent"), /il en manque/);
    await other.click(".legend-reader-close");
    await other.click("#menu-back");
    await other.click("#account-open");
    await other.click("#account-logout");
    await other.waitFor("!Eredita.PlayerAccount.current() && !document.querySelector('#account-dialog').open");
    await openForm(other, true);
    const longPassword = "a".repeat(5000);
    await submit(other, "Santu", longPassword);
    assert.equal((await api("login", "POST", { username: "Santu", password: longPassword })).status, 200);
    assert.deepEqual(await other.evaluate("Eredita.CompetenceProfile.read()"), {});
    assert.equal((await api("session", "GET", undefined, cookie)).body.profile.levels["0-0"], 3);
    assert.deepEqual(await other.errors, []);
    assert.deepEqual(await page.errors, []);

    const newSave = { accountId: afterPurchase.account.id, revision: afterPurchase.revision, writeId: randomUUID(), profile: afterPurchase.profile };
    const saved = await api("profile", "PUT", newSave, cookie);
    assert.equal(saved.body.revision, afterPurchase.revision + 1);
    assert.equal((await api("profile", "PUT", newSave, cookie)).body.revision, saved.body.revision);
    assert.equal((await api("profile", "PUT", { ...newSave, writeId: randomUUID() }, cookie)).status, 409);
    assert.equal((await api("profile", "PUT", { ...newSave, accountId: randomUUID() }, cookie)).status, 401);
    assert.equal((await api("profile", "PUT", newSave)).status, 401);
    console.log("Comptes joueurs : inscription, sauvegarde automatique, récupération et achat de légendes, coupure, redémarrage et isolation validés.");
  } finally {
    await Promise.all([first?.close(), second?.close(), stopServer(server)]);
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
