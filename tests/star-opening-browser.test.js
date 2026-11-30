'use strict';
// Étoile du destin dans le jeu : menu, mode développement, bac à sable, ouverture réelle avec rechargement,
// étoile de victoire, collection dans la bibliothèque et téléphone.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { startStaticServer, startBrowser, delay } = require('../scripts/export-menu-gif');

(async () => {
  const site = await startStaticServer(); let browser;
  const previews = process.env.EREDITA_STAR_PREVIEW_DIR;
  try {
    browser = await startBrowser(); const p = browser.page;
    const shot = async name => { if (!previews) return; fs.mkdirSync(previews, { recursive: true }); const s = await p.send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(previews, name + '.png'), Buffer.from(s.data, 'base64')); };
    const D = 'Eredita.StarOpeningUI.diagnostics()';
    const phase = name => p.waitFor(`${D}?.phase==='${name}'`, 30000);
    const open = async (query = '') => {
      await p.send('Page.navigate', { url: site.url + '?intro=0&quality=low' + query });
      await p.waitFor("document.readyState==='complete' && window.Eredita?.StarOpeningUI && Eredita.GameView?.getState()", 90000);
    };
    // Clique l’étoile jusqu’à la fin de l’ouverture (les clics pendant une animation sont ignorés).
    // Jusqu’à 15 clics animés : budget de temps plutôt qu’un nombre de tours (rendu logiciel lent).
    const playToEnd = async () => {
      const limit = Date.now() + 120000;
      while (Date.now() < limit) {
        const state = await p.evaluate(`${D}.phase`);
        if (state === 'done') return;
        if (state === 'waiting' || state === 'reveal') await p.click('.destiny-star-hit');
        await delay(150);
      }
      throw new Error('Ouverture non terminée en 120 s');
    };
    await p.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // Menu : l’Étoile du destin remplace TUTORIEL ; sans le drapeau, aucun outil de développement.
    await open();
    // Nouveau profil : 100 étoiles à ouvrir, annoncées par la pastille du menu.
    await p.evaluate("localStorage.removeItem('eredita-player-v5')");
    await open();
    assert.equal(await p.evaluate("document.querySelector('[data-destiny-count]').textContent"), '100');
    assert.equal(await p.evaluate("Eredita.StarProfile.snapshot().count"), 100);
    // La suite part d’un profil sans étoile.
    await p.evaluate("localStorage.setItem('eredita-player-v5', JSON.stringify({ destinyStars: { count: 0 } }))");
    assert.deepEqual(await p.evaluate("[...document.querySelectorAll('#main-menu [data-menu-screen]')].map(b=>b.dataset.menuScreen)"), ['play', 'legends', 'competences', 'stars']);
    await p.click('[data-menu-screen="play"]');
    assert.equal(await p.evaluate("!!document.querySelector('.play-lobby [data-menu-screen=\"tutorial\"]')"), true, 'Tutoriel accessible depuis l’armurerie');
    await p.click('#menu-back');
    await p.click('[data-menu-screen="stars"]'); await phase('empty');
    assert.equal(await p.evaluate(`${D}.development`), false, 'Mode développement inaccessible sans ?dev=etoiles');
    assert.match(await p.evaluate("document.querySelector('.destiny-prompt').textContent"), /victoire/);
    await p.click('.destiny-history-button');
    assert.equal(await p.evaluate("document.querySelector('.destiny-history-dialog').open"), true);
    assert.equal(await p.evaluate("document.querySelector('.destiny-history-empty').hidden"), false, 'État vide explicite');
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await p.waitFor("!document.querySelector('.destiny-history-dialog').open");
    assert.equal(await p.evaluate("document.activeElement.classList.contains('destiny-history-button')"), true, 'Le focus revient au bouton après Échap');

    // Mode développement : scénario « rouge depuis le violet » en bac à sable.
    await open('&dev=etoiles');
    await p.click('[data-menu-screen="stars"]'); await phase('empty');
    const realBefore = await p.evaluate("localStorage.getItem('eredita-player-v5')");
    await p.click('.destiny-dev summary');
    await p.evaluate("(()=>{const s=document.querySelector('.destiny-dev select');s.value='mythic-3';})()");
    await p.click('.destiny-dev-row button'); await phase('waiting');
    assert.equal(await p.evaluate(`${D}.sandbox`), true);
    // Double clic pendant l’animation : un seul clic compté.
    await p.click('.destiny-star-hit'); await p.click('.destiny-star-hit');
    await phase('waiting');
    assert.equal(await p.evaluate(`[${D}.rarity, ${D}.attempts, ${D}.orbiters]`).then(v => v.join()), '1,3,1', 'Vert : trois tentatives, l’étoile blanche en orbite');
    await p.click('.destiny-star-hit'); await phase('waiting'); await p.click('.destiny-star-hit'); await phase('waiting');
    assert.equal(await p.evaluate(`${D}.orbiters`), 3, 'Violet : blanche, verte et bleue en orbite');
    await shot('violet');
    await p.click('.destiny-star-hit'); await phase('mythic');
    await p.waitFor(`${D}.orbiters===4`, 30000); await delay(300); await shot('mythique');
    assert.equal(await p.evaluate(`${D}.phase`), 'mythic', 'Les quatre étoiles précédentes tournent autour du cristal rouge');
    // Ouverture terminée : le cristal attend une dernière touche, sans tirage, puis les étoiles le rejoignent et il explose.
    await phase('reveal');
    assert.equal(await p.evaluate(`${D}.exploded`), false, 'Le cristal n’explose pas tout seul');
    assert.equal(await p.evaluate(`${D}.trembling`), true, 'L’étoile rouge tremble (adrénaline)');
    const historyBefore = await p.evaluate("Eredita.StarOpeningUI.diagnostics().attempts");
    await p.click('.destiny-star-hit'); await phase('distributing'); await p.waitFor(`${D}.exploded`, 30000);
    assert.equal(await p.evaluate(`${D}.attempts`), historyBefore, 'La dernière touche ne tire rien');
    await phase('done');
    // Le total se décompte de 0 à sa valeur ; l’étiquette accessible donne d’emblée la valeur finale.
    assert.equal(await p.evaluate("document.querySelector('.destiny-final-total').getAttribute('aria-label')"), '185 poussières neutres');
    await p.waitFor("document.querySelector('.destiny-final-total b')?.textContent==='185'", 15000); await delay(400); await shot('revelation');
    assert.equal(await p.evaluate(`${D}.crystal`), true, 'Cristal rendu dans Blender chargé');
    const reveal = await p.evaluate(`({orbiters:${D}.orbiters, ledger:[...document.querySelectorAll('.destiny-final-ledger b')].map(b=>b.textContent), total:document.querySelector('.destiny-final-total b').textContent,
      name:document.querySelector('.destiny-legend-name')?.textContent, mention:document.querySelector('.destiny-legend-mention')?.textContent, art:!!document.querySelector('.destiny-legend-art img')})`);
    assert.equal(reveal.orbiters, 0, 'Le cristal a explosé : plus aucune étoile en orbite');
    assert.deepEqual(reveal.ledger, ['+10', '+25', '+50', '+100']); assert.equal(reveal.total, '185');
    assert.ok(reveal.name && reveal.mention && reveal.art, 'Illustration, nom et mention de la légende');
    assert.equal(await p.evaluate("localStorage.getItem('eredita-player-v5')"), realBefore, 'Le bac à sable ne touche pas la sauvegarde');
    await p.click('.destiny-continue'); await phase('empty');
    assert.equal(await p.evaluate(`${D}.sandbox`), false);

    // Triche (essais de son) : E force une étoile épique, verrouillée, qui attend la dernière touche.
    const key = async letter => { await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key: letter, text: letter }); await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key: letter }); };
    await key('p'); await phase('reveal');
    assert.equal(await p.evaluate(`${D}.rarity`), 1, 'Triche P : peu commune');
    assert.equal(await p.evaluate(`${D}.trembling`), false, 'Seule l’étoile rouge tremble');
    await p.click('.destiny-star-hit'); await phase('done');
    // Touche pressée pendant une animation : elle n’est pas perdue, elle s’applique ensuite (ici R remplace L).
    await key('l'); await phase('appearing'); await key('r');
    await p.waitFor(`${D}.phase==='reveal' && ${D}.rarity===2`, 60000);
    assert.match(await p.evaluate("document.querySelector('.destiny-sandbox').textContent"), /Triche : rare/);
    await p.click('.destiny-star-hit'); await phase('done');
    await key('e'); await phase('reveal');
    assert.deepEqual(await p.evaluate(`[${D}.rarity, ${D}.sandbox, ${D}.orbiters, document.querySelectorAll('.destiny-ledger-item').length]`), [3, true, 3, 4], 'Triche épique : rang 3, trois étoiles en orbite, quatre gains');
    await p.click('.destiny-star-hit'); await phase('done');
    assert.equal(await p.evaluate("document.querySelector('.destiny-final-kicker').textContent"), 'Étoile épique');
    await key('m'); await phase('reveal');
    assert.equal(await p.evaluate(`${D}.rarity`), 5, 'Triche mythique');
    await p.click('.destiny-star-hit'); await phase('done');
    assert.ok(await p.evaluate("!!document.querySelector('.destiny-legend-name')"), 'Triche mythique : une légende est révélée');
    assert.equal(await p.evaluate("localStorage.getItem('eredita-player-v5')"), realBefore, 'La triche ne touche pas la sauvegarde');
    assert.equal(await p.evaluate("Eredita.StarProfile.snapshot().history.length"), 0, 'Les démonstrations ne créent pas d’historique réel');
    await p.click('.destiny-continue'); await phase('empty');
    // Triche A : parcours complet, trois touches par rareté (échec, échec, amélioration), rouge à la dernière du légendaire.
    await key('a'); await phase('waiting');
    const journeyPath = [];
    for (let tap = 1; tap <= 15; tap += 1) {
      await p.click('.destiny-star-hit');
      await p.waitFor(`['waiting','reveal'].includes(${D}.phase)`, 60000);
      if (tap % 3 === 0) journeyPath.push(await p.evaluate(`${D}.rarity`));
    }
    assert.deepEqual(journeyPath, [1, 2, 3, 4, 5], 'Commune, peu commune, rare, épique, légendaire, puis rouge');
    assert.equal(await p.evaluate(`${D}.phase`), 'reveal');
    await p.click('.destiny-star-hit'); await phase('done');
    assert.ok(await p.evaluate("!!document.querySelector('.destiny-legend-name')"));
    await p.click('.destiny-continue'); await phase('empty');
    // Rien du tirage précédent ne reste affiché.
    assert.deepEqual(await p.evaluate("[document.querySelector('.destiny-rarity').textContent, document.querySelector('.destiny-dust b').textContent]"), ['', '0']);

    // Simulateur.
    await p.evaluate("(()=>{const s=document.querySelectorAll('.destiny-dev select')[1];s.value='10000';})()");
    await p.click('.destiny-dev-row:nth-of-type(2) button');
    await p.waitFor("document.querySelectorAll('.destiny-dev-output tr').length>=10", 20000);
    // Valeur théorique calculée depuis le réglage réel (provisoirement 100 % de rouge ; 5,09 % avec les règles du document).
    const theory = await p.evaluate("(Eredita.StarOpeningCore.exactLegendRate(Eredita.StarOpeningCore.normalizeConfig(Eredita.Config.starOpening))*100).toLocaleString('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:3})");
    assert.ok((await p.evaluate("document.querySelector('.destiny-dev-output').textContent")).includes(`Légende par ouverture (théorique)${theory} %`), `Simulateur : ${theory} % attendu`);

    // Ouverture réelle : étoile créditée, un clic, rechargement de la page, reprise sans relance, versement unique.
    await p.evaluate("Eredita.StarProfile.grant('test:etoile-1', 1)");
    await open('&dev=etoiles');
    assert.equal(await p.evaluate("document.querySelector('[data-destiny-count]').textContent"), '1', 'Pastille du menu');
    await p.click('[data-menu-screen="stars"]'); await phase('ready');
    await p.click('.destiny-star-hit'); await phase('waiting');
    await p.click('.destiny-star-hit'); await p.waitFor(`${D}.phase!=='clicking'`);
    const afterClick = await p.evaluate("JSON.stringify(Eredita.StarProfile.snapshot().active.history)");
    await open('&dev=etoiles');
    await p.click('[data-menu-screen="stars"]');
    await p.waitFor(`['waiting','reveal'].includes(${D}.phase)`, 30000);
    assert.equal(await p.evaluate("JSON.stringify(Eredita.StarProfile.snapshot().active.history)"), afterClick, 'Le clic déjà joué reste acquis après rechargement');
    await playToEnd();
    assert.equal(await p.evaluate(`${D}.exploded`), true, 'Le cristal explose à la fin, quel que soit le résultat');
    const real = await p.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('eredita-player-v5'));return {neutral:s.neutral,count:s.destinyStars.count,dust:s.destinyStars.active.result.dust};})()");
    assert.equal(real.neutral, 10000 + real.dust, 'Poussières ajoutées au vrai solde neutre');
    assert.equal(real.count, 0);
    assert.equal(await p.evaluate("Eredita.StarProfile.snapshot().history.length"), 1, 'Ouverture enregistrée avant Continuer');
    const historySave = await p.evaluate("localStorage.getItem('eredita-player-v5')");
    await p.click('.destiny-history-button');
    assert.equal(await p.evaluate("document.querySelectorAll('.destiny-history-item').length"), 1);
    assert.match(await p.evaluate("document.querySelector('.destiny-history-dust').textContent"), new RegExp(`\\+${real.dust} poussières neutres`));
    assert.ok(await p.evaluate("document.querySelector('.destiny-history-date').dateTime"), 'Date consultable');
    await p.click('.destiny-history-close');
    assert.equal(await p.evaluate("localStorage.getItem('eredita-player-v5')"), historySave, 'Consulter l’historique ne modifie pas les gains');
    await p.click('.destiny-continue'); await phase('empty');
    assert.equal(await p.evaluate("JSON.parse(localStorage.getItem('eredita-player-v5')).neutral"), 10000 + real.dust, 'Aucun second versement');
    await open(); await p.click('[data-menu-screen="stars"]'); await phase('empty');
    await p.click('.destiny-history-button');
    assert.equal(await p.evaluate("document.querySelectorAll('.destiny-history-item').length"), 1, 'Historique conservé après rechargement');
    await p.click('.destiny-history-close');

    // Victoire : une étoile, une seule fois, et accès direct à l’ouverture.
    await p.click('#menu-back');
    await p.click('[data-menu-screen="play"]'); await p.click('#training-button'); await p.waitFor("Eredita.Network.mode==='solo'");
    await p.click('#start-game'); await p.waitFor("Eredita.GameView.getState().phase==='running'");
    await p.evaluate("(()=>{const s=Eredita.GameView.getState();s.players.blue.villages.forEach(v=>v.hp=0);Eredita.Combat.settleDeaths(s);})()");
    await p.waitFor("!document.querySelector('#result-dialog').hidden && !!document.querySelector('[data-destiny-reward]')");
    await p.evaluate("Eredita.UI.render(Eredita.GameView.getState())");
    assert.equal(await p.evaluate("Eredita.StarProfile.snapshot().count"), 1, 'Une seule étoile par victoire');
    await p.click('[data-destiny-open]'); await phase('ready');

    // Collection : niveau et progression dans la bibliothèque.
    const legend = await p.evaluate("Eredita.Mythology.all[0].id");
    await p.evaluate(`(()=>{const s=JSON.parse(localStorage.getItem('eredita-player-v5'));s.legendCollection={'${legend}':3};localStorage.setItem('eredita-player-v5',JSON.stringify(s));})()`);
    await p.click('#menu-back'); await p.click('[data-menu-screen="legends"]');
    await p.waitFor(`!!document.querySelector('.legend-book[data-legend-id="${legend}"] .legend-book-level')`);
    assert.equal(await p.evaluate(`document.querySelectorAll('.legend-book[data-legend-id="${legend}"] .legend-book-level i.is-on').length`), 2);
    await p.click(`.legend-book[data-legend-id="${legend}"]`);
    await p.waitFor("document.querySelector('.legend-reader').dataset.state==='open'", 30000);
    assert.match(await p.evaluate("document.querySelector('.legend-collection-status').textContent"), /Niveau 2.*3 exemplaires · encore 2 pour le niveau 3/);
    await p.click('.legend-reader-close'); await p.waitFor("document.querySelector('.legend-reader').hidden");

    // Achat d’une étoile avec des poussières neutres (décision du 29 novembre 2026).
    await p.click('#menu-back'); await p.click('[data-menu-screen="stars"]'); await phase('ready');
    const wallet = await p.evaluate("({count:Eredita.StarProfile.snapshot().count,neutral:Eredita.StarProfile.snapshot().neutral,visible:!document.querySelector('.destiny-shop').hidden,balance:document.querySelector('.destiny-balance').textContent})");
    assert.equal(wallet.visible, true, 'Bouton d’achat visible devant l’étoile');
    assert.match(wallet.balance, /Solde/);
    await p.click('.destiny-buy');
    await p.waitFor(`Eredita.StarProfile.snapshot().count===${wallet.count + 1}`);
    assert.equal(await p.evaluate('Eredita.StarProfile.snapshot().neutral'), wallet.neutral - 150, 'Une étoile coûte 150 poussières');
    assert.equal(await p.evaluate("document.querySelector('[data-destiny-count]').textContent"), String(wallet.count + 1), 'Pastille du menu à jour');

    // Téléphone : révélation lisible, sans débordement horizontal.
    await p.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await p.click('#menu-back'); await p.click('[data-menu-screen="stars"]'); await phase('ready');
    await p.evaluate("Eredita.StarOpeningUI.playScenario('legend-level')"); await phase('waiting');
    await playToEnd(); await delay(1200); await shot('telephone');
    assert.equal(await p.evaluate("document.documentElement.scrollWidth<=innerWidth && document.querySelector('.destiny-final-card').getBoundingClientRect().right<=innerWidth"), true);
    assert.equal(await p.evaluate("document.querySelector('.destiny-legend-mention').textContent"), 'Niveau supérieur');
    // Historique sur téléphone, avec assez d’entrées pour défiler et une légende au nom long.
    await p.evaluate(`(() => {
      const save = Eredita.CompetenceProfile.read();
      const entry = save.destinyStars.history[0];
      const legend = Eredita.Mythology.all[0];
      save.destinyStars.history = Array.from({ length: 25 }, (_, i) => ({ ...entry, id: 'history-mobile-' + i,
        result: { ...entry.result, finalRarity: 'mythic', legend: { id: legend.id, mention: 'level', after: { level: 2 } } } }));
      localStorage.setItem('eredita-player-v5', JSON.stringify(save));
    })()`);
    await p.click('.destiny-history-button');
    assert.equal(await p.evaluate("document.querySelectorAll('.destiny-history-item').length"), 26, 'Toutes les entrées, dont le dernier résultat migré, restent consultables');
    // Ligne d’une entrée construite ci-dessus (le dernier résultat réel, migré en tête, peut lui aussi contenir une légende).
    assert.match(await p.evaluate("document.querySelector('[data-opening-id=\"history-mobile-0\"] .destiny-history-legend').textContent"), /Niveau supérieur · Niveau 2/);
    assert.equal(await p.evaluate(`(() => { const d = document.querySelector('.destiny-history-dialog'); const r = d.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.height <= innerHeight && d.scrollWidth <= d.clientWidth && d.scrollHeight > d.clientHeight; })()`), true, 'Historique défilable sans débordement sur téléphone');
    await shot('historique-telephone');
    await p.click('.destiny-history-close');
    assert.deepEqual(p.errors, [], 'Aucune erreur JavaScript');
    console.log('Étoile du destin : menu, mode développement, bac à sable, double clic, orbites, révélation, simulateur, rechargement sans relance, versement unique, étoile de victoire, collection et téléphone validés.');
  } finally { if (browser) await browser.close(); await new Promise(resolve => site.server.close(resolve)); }
})().catch(error => { console.error(error); process.exitCode = 1; });
