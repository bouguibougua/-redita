'use strict';
// Passe UX du 25/11/2026 : menu Échap (pause en solo), abandon et écran de fin, fil d’événements,
// alerte d’attaque, clic sur les fiches du bandeau, objectifs « Premiers pas », plancher de lecture 12 px.
const assert=require('node:assert/strict');
const {startStaticServer,startBrowser,delay}=require('../scripts/export-menu-gif');
(async()=>{
 const site=await startStaticServer();let browser;
 try{
  browser=await startBrowser();const p=browser.page;
  await p.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await p.send('Page.navigate',{url:(process.env.EREDITA_TEST_URL||site.url)+'?intro=0&quality=low'});
  await p.waitFor("document.readyState==='complete'&&window.Eredita?.Board3D?.ready&&Eredita.GameView?.getState()",60000);
  await p.evaluate("localStorage.removeItem('eredita-objectives-v1')");
  const key=async k=>{for(const type of ['keyDown','keyUp'])await p.send('Input.dispatchKeyEvent',{type,key:k,code:k,windowsVirtualKeyCode:27});};

  // Armurerie : quatre panneaux égaux, modes détaillés et format rappelé.
  await p.click('[data-menu-screen="play"]');
  const armory=await p.evaluate(`({details:document.querySelectorAll('.play-mode-details').length,format:[...document.querySelectorAll('[data-format-summary]')].map(e=>e.textContent),
    sizes:[...document.querySelectorAll('.play-main-panel')].map(e=>Math.round(e.getBoundingClientRect().width))})`);
  assert.equal(armory.details,3,'Chaque mode détaille son déroulé');
  assert.ok(armory.format.every(t=>/^2 camps/.test(t)),'Le format choisi est rappelé');
  assert.ok(armory.sizes.length===4&&armory.sizes.every(w=>w===armory.sizes[0]),'Quatre panneaux de même largeur');
  // Parcours : fil d’étapes et mode conseillé ; Retour du multijoueur ramène à l’armurerie.
  assert.equal(await p.evaluate("document.querySelector('.play-intro .flow-steps li.is-current').textContent"),'1Mode de jeu');
  assert.equal(await p.evaluate("document.querySelector('#training-button .play-mode-badge')?.textContent"),'Conseillé pour débuter');
  await p.click('#open-multiplayer');await p.waitFor("!document.querySelector('#connection-screen').hidden");
  await p.evaluate("document.querySelector('#room-code').focus()");await p.send('Input.insertText',{text:'ab'});
  await key('Enter');await p.waitFor("document.querySelector('#online-status').classList.contains('error')");
  await p.click('#connection-back');await p.waitFor("document.querySelector('#connection-screen').hidden&&!!document.querySelector('.play-lobby #training-button')");

  // Territoire : consigne, compteur explicite, pas de boutons pour le camp de l’IA.
  await p.click('#training-button');await p.waitFor("Eredita.Network.mode==='solo'");
  const setup=await p.evaluate(`({pill:document.querySelector('.setup-player.red .status-pill').textContent,help:!!document.querySelector('.setup-player.red .setup-help'),
    aiButtons:document.querySelectorAll('.setup-player.blue [data-setup-action]').length,aiState:document.querySelector('.setup-player.blue .setup-waiting')?.textContent})`);
  assert.match(setup.pill,/^Échange : 0\/1 biome choisi$/);
  assert.ok(setup.help,'La consigne d’échange est affichée');
  assert.equal(setup.aiButtons,0,'Aucun bouton pour le camp de l’IA');
  assert.match(setup.aiState,/IA a choisi/);
  // Territoire : rappel du mode, retour aux modes, lancement en un clic (l’échange choisi est appliqué).
  const flow=await p.evaluate(`({mode:document.querySelector('#setup-mode').textContent,step:document.querySelector('#setup-steps .is-current').textContent,
    start:[document.querySelector('#start-game').disabled,document.querySelector('#start-game').textContent],next:document.querySelector('#setup-next').textContent})`);
  assert.equal(flow.mode,'Entraînement · 2 camps');assert.equal(flow.step,'2Territoire');
  assert.deepEqual(flow.start,[false,'Lancer la partie'],'Lancer est possible sans confirmer à part');
  assert.match(flow.next,/^Ensuite : \d+ s de préparation/);
  await p.click('#setup-back');await p.waitFor("Eredita.Network.mode==='pending'&&!!document.querySelector('.play-lobby #training-button')");
  await p.click('#training-button');await p.waitFor("Eredita.Network.mode==='solo'");
  const before=await p.evaluate("Eredita.GameView.getState().players.red.villages[0].biome");
  await p.click('[data-biome-choice][data-player="red"][data-lane="0"]');
  assert.equal(await p.evaluate("[document.querySelector('#start-game').textContent,!!document.querySelector('[data-biome-choice][data-lane=\"0\"][data-player=\"red\"] .biome-swap-tag')].join('|')"),'Échanger et lancer|true');
  await p.click('#start-game');await p.waitFor("Eredita.GameView.getState().phase==='running'");
  assert.notEqual(await p.evaluate("Eredita.GameView.getState().players.red.villages[0].biome"),before,'Le lancement applique l’échange sélectionné');
  // Plateau 2D (étape « champs » du tutoriel) : chaque région garde sa hauteur et ses emplacements restent cliquables,
  // sans être recouverts par la frontière (régression du 4 novembre corrigée le 30 novembre 2026).
  await p.evaluate("document.querySelector('#battlefield').classList.contains('three-mode')&&Eredita.Board3D.toggle()");await delay(300);
  const board2d=await p.evaluate(`(()=>{const lane=document.querySelector('.lane'),red=lane.querySelector('.region.red'),blue=lane.querySelector('.region.blue'),frontier=lane.querySelector('.frontier');
    const h=el=>Math.round(el.getBoundingClientRect().height);const slots=[...red.querySelectorAll('[data-slot-visual]')].map(el=>{const r=el.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!top&&(top===el||el.contains(top)||!!top.closest('.unit'));});
    return {red:h(red),blue:h(blue),frontier:h(frontier),slots};})()`);
  assert.ok(board2d.red>100&&board2d.blue>100&&board2d.frontier<=24,`Bandes du plateau 2D : ${JSON.stringify(board2d)}`);
  assert.ok(board2d.slots.length>=2&&board2d.slots.every(Boolean),`Emplacements rouges cliquables : ${JSON.stringify(board2d.slots)}`);
  await p.evaluate("Eredita.Board3D.toggle()");
  await p.waitFor("[...document.querySelectorAll('#game-feed li')].some(li=>/^Préparation : \\d+ s/.test(li.textContent))",20000);
  await p.evaluate('Eredita.GameView.returnToLobby()');await p.click('[data-menu-screen="play"]');await p.click('#training-button');await p.waitFor("Eredita.Network.mode==='solo'");

  await p.click('[data-setup-action="keep"][data-player="red"]');await p.click('#start-game');
  await p.waitFor("Eredita.GameView.getState().phase==='running'");
  await p.evaluate("(()=>{const s=window.uState=Eredita.GameView.getState();Eredita.AI.update=()=>false;s.preparationRemaining=0;})()");

  // Menu Échap : met en pause en solo, Échap referme et relance.
  await key('Escape');await p.waitFor("!document.querySelector('#game-menu').hidden");
  assert.equal(await p.evaluate('uState.paused'),true,'Le menu fige la partie en solo');
  assert.equal(await p.evaluate("!!document.querySelector('#game-menu #graphics-quality')"),true,'La qualité graphique est dans les réglages');
  await key('Escape');await p.waitFor("document.querySelector('#game-menu').hidden");
  assert.equal(await p.evaluate('uState.paused'),false,'Fermer le menu relance la partie');
  await p.click('#game-menu-button');await p.waitFor("!document.querySelector('#game-menu').hidden");
  await p.click('[data-game-menu="resume"]');await p.waitFor("document.querySelector('#game-menu').hidden&&!uState.paused");

  // Objectifs « Premiers pas » en entraînement.
  await p.waitFor("!document.querySelector('#game-objectives')?.hidden",20000);
  assert.equal(await p.evaluate("document.querySelectorAll('#game-objectives li').length"),5);

  // Alerte : un village du joueur perd des PV → message, clignotement et « −N ».
  await p.evaluate('uState.players.red.villages[0].hp-=30');
  await p.waitFor("[...document.querySelectorAll('#game-feed li')].some(li=>/Votre village 1 est attaqué/.test(li.textContent))",30000);
  await p.waitFor("document.querySelector('[data-map-village][data-player=\"red\"][data-lane=\"0\"]').classList.contains('hud-alert')",30000);
  // Clic sur la fiche du village 2 : sélection du village du joueur.
  await p.click('[data-map-village][data-player="red"][data-lane="1"]');
  await p.waitFor("uState.selectedVillage.playerId==='red'&&uState.selectedVillage.lane===1",20000);

  // Plancher de lecture : aucun texte visible de l’écran de partie sous 11 px (12 px hors deux libellés courts).
  const small=await p.evaluate(`[...document.querySelectorAll('#game-screen *, #game-menu-button *')].filter(e=>{const r=e.getBoundingClientRect();
    return r.width&&r.height&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12;}).map(e=>e.textContent.trim())`);
  assert.ok(small.every(t=>['Échap','Temps normal','Préparation','Overtime'].includes(t)),'Textes sous 12 px : '+small.join(' | '));
  // En 1280×720, les chiffres des fiches de village restent entiers (11 px au plus bas).
  await p.send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});await delay(800);
  assert.equal(await p.evaluate("[...document.querySelectorAll('.game-topbar .map-village-stats span')].every(e=>e.scrollWidth<=e.clientWidth+1&&parseFloat(getComputedStyle(e).fontSize)>=11)"),true,'Fiches lisibles et entières en 1280×720');
  await p.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});await delay(500);

  // Abandon depuis le menu : défaite, raison et récapitulatif.
  await p.click('#game-menu-button');await p.click('[data-game-menu="concede"]');
  assert.match(await p.evaluate("document.querySelector('[data-game-menu-confirm-text]').textContent"),/victoire à votre adversaire/);
  await p.click('[data-game-menu="confirm"]');
  await p.waitFor("!document.querySelector('#result-dialog').hidden");
  const defeat=await p.evaluate(`({title:document.querySelector('#result-title').textContent,copy:document.querySelector('#result-copy').textContent,
    rows:document.querySelectorAll('#result-stats tbody tr').length,result:uState.result,menu:getComputedStyle(document.querySelector('#game-menu-button')).display})`);
  assert.deepEqual([defeat.title,defeat.copy,defeat.result],['Défaite','Vous avez abandonné la partie.','blue']);
  assert.equal(defeat.rows,4,'Récapitulatif : villages, pertes, légendes, or');
  assert.equal(defeat.menu,'none','Le bouton Menu se retire derrière l’écran de fin');

  // Rejouer puis victoire par destruction : le texte suit le format (deux villages).
  await p.click('#restart-game');await p.waitFor("Eredita.GameView.getState().phase==='setup'");
  await p.click('[data-setup-action="keep"][data-player="red"]');await p.click('#start-game');
  await p.waitFor("Eredita.GameView.getState().phase==='running'");
  await p.evaluate("(()=>{const s=Eredita.GameView.getState();s.players.blue.villages.forEach(v=>v.hp=0);Eredita.Combat.settleDeaths(s);})()");
  await p.waitFor("!document.querySelector('#result-dialog').hidden");
  const victory=await p.evaluate(`[document.querySelector('#result-title').textContent,document.querySelector('#result-copy').textContent]`);
  assert.deepEqual(victory,['Victoire','Les deux villages adverses ont été détruits.']);
  await p.click('#result-menu');await p.waitFor("!document.querySelector('#main-menu').hidden&&Eredita.Network.mode==='pending'");
  assert.deepEqual(p.errors,[],'Aucune erreur JavaScript');
  console.log('UX : armurerie, territoire, menu Échap et pause, objectifs, alerte d’attaque, clic sur les fiches, plancher 12 px, abandon, victoire et retour au menu validés.');
 }finally{if(browser)await browser.close();await new Promise(r=>site.server.close(r));}
})().catch(error=>{console.error(error);process.exitCode=1;});
