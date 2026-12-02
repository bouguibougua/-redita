'use strict';
// U Stregu : deux lueurs bleues tournent autour de chaque champ et élevage de la région bénie (3D et 2D).
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {startStaticServer,startBrowser,delay}=require('../scripts/export-menu-gif');
(async()=>{
 const site=await startStaticServer();let browser;
 try{
  browser=await startBrowser();const p=browser.page;
  await p.send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await p.send('Page.navigate',{url:(process.env.EREDITA_TEST_URL||site.url)+'?intro=0'});
  await p.waitFor('window.Eredita?.Board3D?.ready&&Eredita.GameView?.getState()');
  await p.waitFor('Eredita.CropModels.ready&&Eredita.LivestockModels.ready',45000);
  await p.click('[data-menu-screen="play"]');await p.click('#training-button');await p.waitFor("Eredita.Network.mode==='solo'");
  await p.evaluate(`(()=>{const E=Eredita,s=window.sState=E.GameView.getState();E.AI.update=()=>false;s.phase='running';s.preparationRemaining=3600;s.units=[];s.paused=false;
    for(const player of Object.values(s.players))for(const v of player.villages){v.biome='plaine';v.slots=E.Biomes.createSlots('plaine');v.terrain={};v.destroyed=false;v.blessingUntil=0;}
    const v=s.players.red.villages[0],hp=3*E.Livestock.get('chevre').hpPerAnimal;
    E.Crops.place(s,'red',0,0,'ble');v.slots[1].content={category:'livestock',type:'chevre',count:3,hp,maxHp:hp,reproductionProgress:0,source:'test'};
    E.Crops.place(s,'red',1,0,'ble');
    document.querySelectorAll('dialog[open]').forEach(d=>d.close());E.UI.render(s);E.Board3D.update(s,true);
    window.sTile=(owner='red',lane=0)=>E.Board3D.getXRContext().terrainGroup.children.find(g=>g.userData.playerId===owner&&g.userData.lane===lane);
    window.sOrbits=(owner,lane)=>{const found=[];sTile(owner,lane).traverse(o=>{if(o.name==='stregu-benediction')found.push(o);});return found;};
  })()`);
  assert.equal(await p.evaluate('sOrbits("red",0).length'),0,'Aucune lueur sans bénédiction');

  // Bénédiction de la région 1 (effet réel : blessingUntil, 120 s).
  await p.evaluate('sState.players.red.villages[0].blessingUntil=sState.elapsed+120;Eredita.UI.render(sState);Eredita.Board3D.update(sState)');
  const orbits=await p.evaluate(`(()=>{const list=sOrbits('red',0);window.sOrbit=list[0];return list.map(o=>({slot:o.userData.streguSlot,
    wisps:o.children.length,sprites:o.children.map(w=>w.children.length),blend:o.children[0].children[0].material.blending,
    radius:Math.hypot(o.children[0].children[0].position.x,o.children[0].children[0].position.z),pickable:o.children[0].children.some(s=>s.raycast===s.constructor.prototype.raycast)}));})()`);
  assert.deepEqual(orbits.map(o=>o.slot),[0,1],'Une orbite par champ et par élevage, aucune sur les slots vides');
  assert.ok(orbits.every(o=>o.wisps===2&&o.sprites.every(n=>n===5)),'Deux lueurs (cœur, halo) avec leur traînée');
  assert.ok(orbits.every(o=>o.radius>.36&&!o.pickable&&o.blend===2),'Lueurs additives autour de la pastille, sans gêner la sélection');
  assert.equal(await p.evaluate('sOrbits("red",1).length'),0,'La bénédiction reste locale à la région');
  assert.equal(await p.evaluate("document.querySelector('.region.red[data-lane=\"0\"]').classList.contains('mythology-blessed')"),true);
  assert.equal(await p.evaluate("document.querySelector('.region.red[data-lane=\"1\"]').classList.contains('mythology-blessed')"),false);
  assert.equal(await p.evaluate("getComputedStyle(document.querySelector('.region.red[data-lane=\"0\"] .slot.livestock'),'::before').animationName"),'stregu-orbit');

  // Les lueurs tournent pendant la partie et s'arrêtent en pause.
  // Le rendu logiciel des tests est lent : on attend des images, pas une durée.
  const frames=n=>p.waitFor(`Eredita.Board3D.getXRContext().renderer.info.render.frame>=window.sFrame+${n}`,60000);
  const mark=()=>p.evaluate('window.sFrame=Eredita.Board3D.getXRContext().renderer.info.render.frame');
  const rotation=()=>p.evaluate('sOrbits("red",0)[0].rotation.y');
  const start=await rotation();
  await p.waitFor(`Math.abs(sOrbits("red",0)[0].rotation.y-(${start}))>.05`,60000);
  await p.evaluate('sState.paused=true');await mark();await frames(2);const frozen=await rotation();await mark();await frames(4);
  assert.equal(await rotation(),frozen,'Les lueurs s’arrêtent en pause');
  await p.evaluate('sState.paused=false');

  const folder=process.env.EREDITA_STREGU_PREVIEW_DIR;
  if(folder){
    await p.evaluate(`(()=>{const B=Eredita.Board3D,c=B.getXRContext(),t=sTile();B.setMode(true);B.update(sState,true);const v=new c.THREE.Vector3();t.getObjectByName('stregu-benediction').getWorldPosition(v);B.strategyCamera.jumpTo(v.x+.6,v.z+.6,.2);})()`);
    await delay(1500);fs.mkdirSync(folder,{recursive:true});
    const shot=await p.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(folder,'stregu.png'),Buffer.from(shot.data,'base64'));
  }

  // Fin de la bénédiction : les lueurs disparaissent ; le rendu ne touche pas aux règles.
  const before=await p.evaluate('JSON.stringify(sState)');await p.evaluate('Eredita.Board3D.update(sState,true)');
  assert.equal(await p.evaluate('JSON.stringify(sState)'),before,'Le rendu ne modifie pas les règles');
  await p.evaluate('sState.players.red.villages[0].blessingUntil=sState.elapsed-1;Eredita.UI.render(sState);Eredita.Board3D.update(sState)');
  assert.equal(await p.evaluate('sOrbits("red",0).length'),0,'Les lueurs disparaissent à la fin de la bénédiction');
  assert.equal(await p.evaluate("document.querySelector('.region.red[data-lane=\"0\"]').classList.contains('mythology-blessed')"),false);
  assert.deepEqual(p.errors,[]);
  console.log('U Stregu : deux lueurs bleues en orbite autour des champs et élevages bénis, locales, en pause, en 2D et 3D, retirées à la fin.');
 }finally{if(browser)await browser.close();await new Promise(r=>site.server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
