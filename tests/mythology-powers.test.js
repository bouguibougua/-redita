'use strict';
const assert = require('node:assert/strict'), { test } = require('node:test');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
function fixture() {
  const context = vm.createContext({ window: {}, console });
  for (const name of ['config','biomes','crops','livestock','units','buildings','transport','equipment','animals','economy','board','fata-lake','combat',
    'bad-omen','mythology-data','legend-levels','mythology-effects','mythology-match']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname,'..','js',name+'.js'),'utf8'),context,{filename:name+'.js'});
  }
  const E=context.window.Eredita, s=E.Board.createState('classic');
  s.phase='running';s.preparationRemaining=0;s.reinforcementEpoch='powers';E.MythologyEffects.init(s);
  for(const p of Object.values(s.players)) for(const v of p.villages){v.biome='plaine';v.slots=E.Biomes.createSlots('plaine');}
  let next=0;
  const cast=(id,target={},playerId='red')=>E.MythologyEffects.activate(s,{epoch:s.reinforcementEpoch,playerId,legendId:id,target,activationId:'power-'+(++next)});
  const deploy=(owner='red',lane=0)=>{const v=s.players[owner].villages[lane],r=v.residents.find(p=>p.mission==='disponible');
    assert.equal(E.Economy.deployResident(s,owner,lane,r.id,'attaque'),true);return s.units.find(u=>u.residentId===r.id);};
  const kill=(owner='red',lane=0)=>{const v=s.players[owner].villages[lane],r=v.residents.find(p=>!p.unitId);E.Economy.removeResident(s,owner,lane,r.id);return r;};
  const setRandom=value=>vm.runInContext('Math.random=()=>'+JSON.stringify(value),context);
  return {E,s,cast,deploy,kill,setRandom};
}
test('all sixteen powers have an independent implementation and do not load the retired card/deck engine',()=>{
  const {E}=fixture();assert.equal(E.Mythology.all.length,16);
  for(const legend of E.Mythology.all) assert.equal(E.MythologyMatch.activatable(legend),true,legend.name);
  assert.equal(E.Cards,undefined);assert.equal(E.CardGame,undefined);assert.equal(E.CardEffects,undefined);
});
test('A Strega halves the yield of an enemy region for two minutes on the match clock',()=>{
  const {E,s,cast}=fixture(),v=s.players.blue.villages[0];
  assert.equal(cast('a-stregha',{playerId:'blue',lane:0}).accepted,true);assert.equal(E.MythologyEffects.productionMultiplier(s,v),.5);
  s.elapsed=119.99;assert.equal(E.MythologyEffects.productionMultiplier(s,v),.5);
  s.elapsed=120;assert.equal(E.MythologyEffects.productionMultiplier(s,v),1);
  assert.equal(cast('a-stregha',{playerId:'red',lane:0}).accepted,false,'Cannot curse own region');
});
// Ajout du concepteur du 2 décembre 2026 : un vrai lac dans une de ses régions, à un endroit fixe selon le biome.
test('A Fata places a lake in one of the caster’s own regions and speeds fishing by exactly 25 percent',()=>{
  const {E,s,cast}=fixture(),v=s.players.red.villages[0],r=v.residents[0],[spotX,spotZ]=E.Config.fataLake.spots.plaine;
  assert.equal(E.Mythology.get('a-fata').gameplay.targetMode,'allied-region');
  assert.deepEqual([...E.MythologyEffects.targets(s,'red','a-fata')].map(t=>t.playerId),['red','red','red','red']);
  assert.equal(cast('a-fata',{playerId:'blue',lane:0}).accepted,false,'Jamais chez l’adversaire');
  assert.equal(cast('a-fata',{playerId:'red',lane:0,x:1,z:0}).accepted,false,'Le joueur ne choisit pas l’endroit');
  assert.equal(cast('a-fata',{playerId:'red',lane:0}).accepted,true);
  const lake=v.terrain.lake;
  assert.ok(lake.x>0&&Math.abs(lake.x+lake.rx-E.Config.fataLake.sideLimit)<1e-3&&Math.abs(lake.z-spotZ)<.1,`Dans le coin prévu du biome (${lake.x}, ${lake.z})`);
  assert.ok(spotX>0);
  assert.ok(lake.rx>=.5&&lake.rz>=.2&&Math.max(lake.rx/lake.rz,lake.rz/lake.rx)<=2.4,'Un lac ovale, pas une bande');
  assert.equal(E.MythologyEffects.quote(s,'red','a-fata',{playerId:'red',lane:0}).reason,'Cette région a déjà un lac.');
  assert.equal(E.MythologyEffects.targets(s,'red','a-fata').some(t=>t.lane===0),false);
  E.Buildings.buildT1(s,'red',0,'boucherie');assert.equal(E.Economy.assignResidentJob(s,'red',0,r.id,'peche'),true);
  E.Economy.updateProduction(s,E.Config.temporaryProduction.fishingInterval/1.25);
  assert.equal(v.resources.poisson,E.Config.temporaryProduction.fishAmountPerWorker*1.2);
  // Le pêcheur se tient sur la rive : au sec, mais tout près de l'eau.
  const spot=E.CharacterAI.residentPoint(s,v,r),body=E.Config.characterAI.bodyRadius;
  assert.equal(E.FataLake.wet(s,spot,body),false);assert.equal(E.FataLake.wet(s,spot,body+.15),true);
});
test('A Fata’s lake always sits in the same corner of a biome and never covers the village, a field or the sea',()=>{
  const {E,s}=fixture(),p=E.Config.villagePresentation,env=E.Config.environment3d;
  for(const format of ['classic','simplified']){
    const state=E.Board.createState(format),width=E.Board.widthScale(state);
    for(const biome of ['plaine','montagne','littoral']){
      const v=state.players.blue.villages[1];v.biome=biome;v.slots=E.Biomes.createSlots(biome);
      const lake=E.FataLake.place(state,v);
      assert.deepEqual(E.FataLake.place(state,v),lake,`${format} ${biome} : toujours le même lac`);
      assert.equal(E.FataLake.fits(v,width,lake.x*width,lake.z,lake.rx*width,lake.rz),true,`${format} ${biome}`);
      assert.ok(lake.z-lake.rz>p.front&&lake.z+lake.rz<(biome==='littoral'?env.waterStart:env.tileHalfDepth),`${format} ${biome} : dans la région, hors de l’enceinte et de la mer`);
      const mirror=state.players.red.villages[1];mirror.biome=biome;mirror.slots=E.Biomes.createSlots(biome);
      assert.equal(E.FataLake.place(state,mirror).x,-lake.x,`${format} ${biome} : coin en miroir pour le Rouge et le Bleu`);
    }
  }
  assert.ok(s);
});
test('people walk around A Fata’s corner lake by its open side and anybody standing where it appears steps onto the shore',()=>{
  const {E,s,cast,deploy}=fixture(),v=s.players.red.villages[0],body=E.Config.characterAI.bodyRadius;
  const at=(z,x=0)=>({position:E.Board.combatPosition(z-E.Config.villagePresentation.regionCenter),lanePosition:0,terrainOffset:x});
  const [spotX,spotZ]=E.Config.fataLake.spots.plaine;
  const wader=deploy(),walkers=[deploy(),deploy()];
  Object.assign(wader,at(spotZ,spotX));
  assert.equal(cast('a-fata',{playerId:'red',lane:0}).accepted,true);
  const lake=v.terrain.lake;
  assert.equal(E.FataLake.wet(s,wader,body),false,'Sorti de l’eau dès l’apparition du lac');
  // Derrière le lac, dans l'axe, puis entre son centre et le bord de la colonne : chacun fait le tour par l'intérieur.
  walkers.forEach((walker,i)=>Object.assign(walker,at(lake.z-lake.rz-.4-i*.2,i?lake.x+.25:lake.x)));
  for(const walker of walkers){
    let passed=false;const goal=walker.terrainOffset;
    for(let i=0;i<900&&!passed;i++){
      E.CharacterAI.moveUnit(s,walker,at(2.4,goal),walker.speed,.05);
      assert.equal(E.FataLake.wet(s,walker,body-1e-6),false,'Jamais dans l’eau');
      passed=E.Board.combatZ(walker.position)+E.Config.villagePresentation.regionCenter>lake.z+lake.rz;
    }
    assert.ok(passed,`Il fait le tour du lac au lieu de rester bloqué (départ ${goal})`);
  }
});
test('L’Orcu and U Surpatore have the specified stats; the boar becomes one vampire on death',()=>{
  const {E,s,cast}=fixture();cast('l-orcu',{playerId:'red',lane:0});
  const orcu=s.units[0];assert.equal(orcu.hp,200);assert.equal(orcu.damage,30);assert.ok(orcu.speed<E.Config.units.habitant.speed);
  const pop=s.players.red.villages[0].population;cast('u-surpatore',{playerId:'red',lane:0});const u=s.units[1];
  assert.equal(u.role,'sanglier');u.hp=0;E.Combat.settleDeaths(s);
  assert.equal(u.mythologyForm,'vampire');assert.equal(u.hp,40);assert.equal(u.maxHp,40);assert.equal(u.damage,11);assert.equal(u.animalType,null);
  assert.equal(s.players.red.villages[0].population,pop);u.hp=0;E.Combat.settleDeaths(s);assert.ok(!s.units.includes(u));
  assert.equal(s.mythology.deaths.filter(d=>d.identity.includes(String(u.id)+':')).length,2);
});
test('U Magu buffs only the next true newborn in every surviving allied village',()=>{
  const {E,s,cast}=fixture();cast('u-magu');
  for(const v of s.players.red.villages){const first=E.Economy.addResident(v,s),second=E.Economy.addResident(v,s);
    assert.equal(first.mythologyStatMultiplier,2);assert.equal(first.mythologyScale,1.5);assert.equal(second.mythologyMagu,undefined);
    assert.equal(E.Economy.deployResident(s,'red',v.lane,first.id,'attaque'),true);
    const u=s.units.find(x=>x.residentId===first.id);assert.equal(u.hp,E.Config.units.guerrier.hp*2);assert.equal(u.damage,E.Config.units.guerrier.damage*2);assert.equal(u.speed,E.Config.units.guerrier.speed*2);
  }
  assert.equal(E.Economy.addResident(s.players.blue.villages[0],s).mythologyMagu,undefined);
});
test('U Lupu Mannaru transforms only a free untrained human, otherwise the next newborn; structures only',()=>{
  const {E,s,cast}=fixture(),v=s.players.red.villages[0];
  v.residents[0].profession='guerrier';v.residents[1].mission='chasse';const selected=v.residents[2].id;
  cast('u-lupu-mannaru',{playerId:'red',lane:0});let u=s.units[0];
  assert.ok(!v.residents.some(r=>r.id===selected));assert.equal(u.hp,60);assert.equal(u.damage,20);assert.equal(u.structuresOnly,true);
  v.residents.forEach(r=>r.mission='chasse');cast('u-lupu-mannaru',{playerId:'red',lane:0});assert.equal(v.nextLupuCharges,1);
  const born=E.Economy.addResident(v,s);assert.ok(!v.residents.includes(born));assert.equal(v.nextLupuCharges,0);
  const enemy=E.Units.create('blue',0,'habitant');enemy.position=u.position; s.units.push(enemy);
  const hp=enemy.hp;E.Combat.update(s,.1);assert.equal(enemy.hp,hp,'Lupu does not attack an enemy human in range');
});
test('Anima in Pena creates one task-capable, profession-locked 1 HP / 1 DPS soul per allied column death',()=>{
  const {E,s,cast,kill}=fixture(),v=s.players.red.villages[0];kill();kill();kill('blue');const population=v.population;
  assert.equal(cast('anima-in-pena',{playerId:'red',lane:0}).accepted,true);
  const souls=v.residents.filter(r=>r.isLegend);assert.equal(souls.length,2);assert.equal(v.population,population);
  assert.equal(E.Economy.canSetProfession(s,'red',0,souls[0].id,'habitant'),false);
  E.Buildings.buildT1(s,'red',0,'artisanat');assert.equal(E.Economy.assignResidentJob(s,'red',0,souls[0].id,'chasse'),true);
  assert.equal(E.Economy.deployResident(s,'red',0,souls[1].id,'attaque'),true);
  const unit=s.units.find(u=>u.residentId===souls[1].id);assert.equal(unit.hp,1);assert.equal(unit.damage/E.Config.combat.attackInterval,1);
});
test('A Squadra d’Arozza resurrects only unclaimed human deaths in the last minute, once, with equipment',()=>{
  const {E,s,cast,kill}=fixture(),v=s.players.red.villages[0];kill();s.elapsed=20;v.residents[0].tool='fer';const recent=kill();
  s.elapsed=70;const before=v.population;assert.equal(cast('squadra-arozza').accepted,true);assert.equal(v.population,before+1);
  assert.equal(v.residents.at(-1).tool,'fer');assert.notEqual(v.residents.at(-1).id,recent.id);assert.equal(cast('squadra-arozza').accepted,false);
});
test('U Diavule deals exactly 400 damage in 66 impacts to exposed targets of both camps',()=>{
  const {E,s,cast,deploy}=fixture(),units=[],crops=[];
  for(const owner of ['red','blue']){
    const v=s.players[owner].villages[0],u=deploy(owner);u.position=owner==='red'?20:80;u.hp=u.maxHp=1000;units.push(u);
    E.Crops.place(s,owner,0,0,'ble');v.slots[0].content.hp=v.slots[0].content.maxHp=1000;crops.push(v.slots[0].content);
    v.slots[1].content={category:'livestock',type:'chevre',count:50,hp:1000,maxHp:1000};crops.push(v.slots[1].content);
    const worker=v.residents.find(r=>!r.unitId);worker.mission='agriculture';worker.workPosition=owner==='red'?20:80;v.jobs.agriculture=1;
    v.buildings.push({type:'artisanat',level:1});
  }
  units.forEach(u=>{u.hp=u.maxHp=1000;});
  const idle=s.players.red.villages[0].residents.find(r=>r.mission==='disponible'),hp=s.players.red.villages[0].hp;
  assert.equal(cast('u-diavulu',{lane:0}).accepted,true);
  assert.ok([...units,...crops].every(t=>t.hp===990),'Only the first ten-damage hit is immediate');
  assert.equal(s.players.red.villages[0].burn.casterId,'red');assert.equal(s.players.red.villages[0].burnUntil,66);
  const pulse=t=>{s.elapsed=t;E.MythologyEffects.update(s,.1);};
  pulse(.99);assert.ok(units.every(u=>u.hp===990));pulse(1);assert.ok(units.every(u=>u.hp===984));
  s.paused=true;pulse(1);assert.ok(units.every(u=>u.hp===984));s.paused=false;
  pulse(65);assert.ok([...units,...crops].every(t=>t.hp===600));pulse(66);pulse(100);assert.ok([...units,...crops].every(t=>t.hp===600),'No 67th hit');
  for(const owner of ['red','blue']){const v=s.players[owner].villages[0];assert.equal(v.hp,hp);assert.equal(v.buildings.length,1);assert.equal(v.population,4);assert.equal(v.jobs.agriculture,0);}
  assert.ok(s.players.red.villages[0].residents.includes(idle));assert.equal(E.MythologyEffects.isBurned(s,s.players.red.villages[0]),false);
  assert.ok(E.Crops.canPlace(s,'red',0,2,'ble'));
  assert.equal(E.Mythology.get('u-diavule').gameplay.shortDescription,'Anéantit le village de votre adversaire.');
  s.players.red.villages[0].destroyed=true;assert.equal(cast('u-diavulu',{lane:0}).accepted,false);
});
test('Diavule fire starts during preparation, pauses, expires at 66 seconds and protects home units and other columns',()=>{
  const {E,s,cast}=fixture();s.preparationRemaining=60;
  const add=(owner,lane,position)=>{const u=E.Units.create(owner,lane,'habitant');u.position=position;u.hp=u.maxHp=1000;s.units.push(u);return u;};
  const exposed=add('blue',0,80),safe=add('red',0,0),other=add('blue',1,80);
  cast('u-diavulu',{lane:0});assert.equal(exposed.hp,990);assert.equal(safe.hp,1000);assert.equal(other.hp,1000);
  s.preparationRemaining=59;E.MythologyEffects.updateBurns(s);assert.equal(exposed.hp,984);
  s.paused=true;E.MythologyEffects.updateBurns(s);assert.equal(exposed.hp,984);s.paused=false;
  s.preparationRemaining=0;E.MythologyEffects.updateBurns(s);assert.equal(exposed.hp,630);
  s.elapsed=5;E.MythologyEffects.update(s,.1);assert.equal(exposed.hp,600);
  s.elapsed=6;E.MythologyEffects.update(s,.1);assert.equal(exposed.hp,600);assert.equal(E.MythologyEffects.isBurned(s,s.players.red.villages[0]),false);
});
test('Diavule damage remains idempotent and a new cast can restart the same column during preparation',()=>{
 const {E,s,cast}=fixture();s.preparationRemaining=60;const u=E.Units.create('blue',0,'habitant');u.position=80;u.hp=u.maxHp=1000;s.units.push(u);
 const first=cast('u-diavulu',{lane:0});const id=s.players.red.villages[0].burn.id;
 E.MythologyEffects.activate(s,{epoch:s.reinforcementEpoch,playerId:'red',legendId:'u-diavulu',target:{lane:0},activationId:first.activationId});assert.equal(u.hp,990);
 cast('u-diavulu',{lane:0},'blue');assert.equal(u.hp,980);assert.notEqual(s.players.red.villages[0].burn.id,id);assert.equal(s.players.red.villages[0].burn.casterId,'blue');
});
test('A Mumma turns only intruders back toward their home',()=>{
  const {E,s,cast,deploy}=fixture(),intruder=deploy('blue'),outside=deploy('blue',1),friendly=deploy('red',2);
  intruder.position=20;outside.position=80;friendly.position=20;cast('a-mumma');
  assert.equal(intruder.mythologyRetreating,true);assert.equal(outside.mythologyRetreating,undefined);assert.equal(friendly.mythologyRetreating,undefined);
  E.Combat.update(s,.1);assert.ok(intruder.position>20);
});
test('both camps stay fully visible before and after the legacy vision powers',()=>{
  const {E,s,cast,deploy}=fixture();
  const attack=deploy('blue'),civilian=s.players.blue.villages[0].residents.find(r=>!r.unitId);
  for(const viewer of ['red','blue'])for(const owner of ['red','blue'])for(const v of s.players[owner].villages){
    for(const biome of ['plaine','montagne','littoral']){
      v.biome=biome;
      const known=E.MythologyEffects.vision(s,viewer,v);
      assert.equal(known.fraction,1);assert.equal(known.people,true);assert.equal(known.all,true);
    }
    assert.equal(E.MythologyEffects.residentVisible(s,viewer,v,civilian),true);
    assert.equal(E.MythologyEffects.unitVisible(s,viewer,attack),true);
  }
  assert.equal(cast('u-mazzeru',{playerId:'red',lane:0}).accepted,true);
  assert.equal(cast('oeil-sainte-lucie').accepted,true);
  s.elapsed=700;
  assert.equal(E.MythologyEffects.unitVisible(s,'red',attack),true);
  assert.equal(E.MythologyEffects.residentVisible(s,'red',s.players.blue.villages[0],civilian),true);
  assert.equal(E.MythologyEffects.vision(s,'red',s.players.blue.villages[1]).all,true);
});
test('U Fullettu places five fast units one at a time; resource transfers conserve resources and stop on pause',()=>{
  const {E,s,cast}=fixture();for(const v of s.players.blue.villages)v.resources.ble=20;
  for(let step=0;step<5;step++){
    const target={playerId:'red',lane:step%2,position:23+step*4,terrainOffset:-1+step*.4,step};
    assert.equal(cast('u-fullettu',target).accepted,true);
    assert.equal(s.units.length,step+1);
    const unit=s.units.at(-1);
    assert.deepEqual([unit.lane,unit.position,unit.terrainOffset],[target.lane,target.position,target.terrainOffset]);
  }
  const units=s.units.filter(u=>u.mythologyLegendId==='u-fullettu');assert.equal(units.length,5);
  assert.equal(s.matchStats.red.legends,1);
  for(const u of units){assert.equal(u.hp,20);assert.equal(u.damage,0);assert.ok(u.position>=0&&u.position<50);u.position=100;}
  const total=()=>Object.values(s.players).flatMap(p=>p.villages).reduce((sum,v)=>sum+v.resources.ble,0);
  const before=total();E.MythologyEffects.update(s,E.Config.reinforcementPowers.fullettuGatherInterval);
  assert.equal(s.players.red.villages.reduce((n,v)=>n+v.resources.ble,0),5);assert.equal(total(),before);
  s.paused=true;E.MythologyEffects.update(s,100);assert.equal(s.players.red.villages.reduce((n,v)=>n+v.resources.ble,0),5);
});
test('follets require a free precise point on dry allied land',()=>{
  const {E,s,cast}=fixture();
  for(const player of Object.values(s.players))for(const village of player.villages)village.biome='littoral';
  const point={playerId:'red',lane:0,position:22,terrainOffset:.8,step:0};
  assert.equal(cast('u-fullettu',{}).accepted,false);
  assert.equal(cast('u-fullettu',{...point,position:44}).accepted,false);
  assert.equal(cast('u-fullettu',{...point,playerId:'blue',position:78}).accepted,false);
  assert.equal(cast('u-fullettu',point).accepted,true);
  assert.equal(cast('u-fullettu',{...point,step:1}).accepted,false);
  assert.equal(cast('u-fullettu',{...point,playerId:'blue',position:78},'blue').accepted,true);
  assert.equal(s.units.length,2);
  for(const unit of s.units){assert.equal(E.Transport.waterOwnerAt(s,unit.lane,unit.position),null);
    assert.ok(unit.ownerId==='red'?unit.position<50:unit.position>50);}
});
test('activation is idempotent, validates target and epoch, and refuses pause',()=>{
  const {E,s}=fixture(),request={epoch:'powers',activationId:'one',legendId:'u-magu',playerId:'red',target:{}};
  assert.equal(E.MythologyEffects.activate(s,request).accepted,true);assert.equal(E.MythologyEffects.activate(s,request).accepted,true);
  assert.equal(s.players.red.villages[0].nextMaguCharges,1);
  assert.equal(E.MythologyEffects.activate(s,{...request,activationId:'two',epoch:'old'}).accepted,false);
  s.paused=true;assert.equal(E.MythologyEffects.activate(s,{...request,activationId:'three'}).accepted,false);
});

test('Sainte-Lucie reveals every enemy village statistic only to its owner until match end',()=>{
  const {E,s,cast}=fixture();
  for(const owner of ['red','blue'])for(const viewer of ['red','blue'])assert.equal(E.MythologyEffects.canSeeStats(s,viewer,owner),viewer===owner);
  assert.equal(cast('oeil-sainte-lucie').accepted,true);
  assert.equal(E.MythologyEffects.canSeeStats(s,'red','blue'),true);
  assert.equal(E.MythologyEffects.canSeeStats(s,'blue','red'),false);
  s.elapsed=9999;assert.equal(E.MythologyEffects.canSeeStats(s,'red','blue'),true);
  const snapshot=JSON.parse(JSON.stringify(s));assert.equal(E.MythologyEffects.canSeeStats(snapshot,'red','blue'),true);
  assert.equal(E.MythologyEffects.canSeeStats(E.Board.createState('simplified'),'red','blue'),false);
  assert.equal(E.MythologyEffects.canSeeStats(s,'intruder','blue'),false);
});

test('Roccapina regroups only allied deployed military, preserving longitudinal position and origin in both formats',()=>{
  for(const format of ['classic','simplified'])for(const owner of ['red','blue']){
    const {E,s}=fixture();Object.assign(s,E.Board.createState(format),{phase:'running',preparationRemaining:0,reinforcementEpoch:'lion'});E.MythologyEffects.init(s);
    for(const p of Object.values(s.players))for(const v of p.villages){v.biome='plaine';v.slots=E.Biomes.createSlots('plaine');}
    const count=s.players[owner].villages.length,targetLane=count-1,foe=owner==='red'?'blue':'red';
    const troops=['guerrier','ravageur','chasseur'].map((profession,i)=>{
      const v=s.players[owner].villages[0],r=v.residents[i];
      assert.equal(E.Economy.deployResident(s,owner,0,r.id,i===2?'defense':'attaque',profession),true);
      const u=s.units.find(x=>x.residentId===r.id);u.position=17+i*21;u.hp-=3;return u;
    });
    const enemies=E.Units.create(foe,0,'guerrier'),animal=E.Units.create(owner,0,'chien'),worker=E.Units.create(owner,0,'habitant',{profession:'chasseur'});worker.autoDefense=true;
    const dead=E.Units.create(owner,0,'guerrier');dead.hp=0;
    const legend=E.Units.create(owner,0,'ravageur');legend.isLegend=true;
    const unaffected=[enemies,animal,worker,dead,legend];s.units.push(...unaffected);
    const before=troops.map(u=>({...u})),others=JSON.stringify(unaffected),villages=JSON.stringify(s.players);
    troops[0].redirectTarget=1;troops[0].redirectOrigin=0;troops[0].waitingForRedirect=true;
    s.pendingRedirects=[{key:owner+'-0',playerId:owner,fromLane:0,candidates:[1]}];
    const request={epoch:'lion',playerId:owner,legendId:'lion-roccapina',target:{playerId:owner,lane:targetLane},activationId:'roar'};
    assert.equal(E.MythologyEffects.activate(s,request).accepted,true);
    troops.forEach((u,i)=>{assert.equal(u.lane,targetLane);assert.equal(u.lanePosition,targetLane);for(const key of ['position','originLane','residentId','hp','maxHp','damage','stance','profession','tool','armor'])assert.equal(u[key],before[i][key],key);assert.equal(u.redirectTarget,null);assert.equal(u.waitingForRedirect,false);});
    assert.equal(JSON.stringify(s.players),villages);assert.equal(JSON.stringify(unaffected),others);assert.equal(s.pendingRedirects.length,0);
    const lion=s.units.find(u=>u.mythologyLegendId==='lion-roccapina');assert.equal(lion.hp,145);assert.equal(lion.damage,20);assert.equal(lion.ownerId,owner);
    const after=JSON.stringify(s.units);assert.equal(E.MythologyEffects.activate(s,request).accepted,true);assert.equal(JSON.stringify(s.units),after,'replay never invokes/regroups twice');
  }
});
test('Roccapina rejects pause, bad targets and stale matches without moving units',()=>{
  const {E,s,deploy}=fixture();deploy();const before=JSON.stringify(s.units);
  const request={epoch:s.reinforcementEpoch,playerId:'red',legendId:'lion-roccapina',target:{playerId:'red',lane:0},activationId:'lion-refusal'};
  s.paused=true;assert.equal(E.MythologyEffects.activate(s,request).accepted,false);s.paused=false;
  for(const target of [{playerId:'red',lane:-1},{playerId:'red',lane:.5},{lane:0},{playerId:'red',lane:0,extra:true}])assert.equal(E.MythologyEffects.activate(s,{...request,target}).accepted,false);
  assert.equal(E.MythologyEffects.activate(s,{...request,epoch:'old'}).accepted,false);assert.equal(JSON.stringify(s.units),before);
});
test('Roccapina deals 20 per hit using the existing combat cadence, and only appears in its own territory',()=>{
  const {E,s,cast}=fixture();
  assert.equal(cast('lion-roccapina',{playerId:'blue',lane:0}).accepted,false,'Jamais invoqué chez l’adversaire');
  assert.equal(cast('lion-roccapina',{playerId:'red',lane:0}).accepted,true);const lion=s.units[0];
  const enemy=E.Units.create('blue',0,'habitant');enemy.position=lion.position+.5;s.units.push(enemy);
  const startingHp=enemy.hp;
  E.Combat.update(s,.01);assert.equal(enemy.hp,startingHp-20);assert.equal(lion.damage,20);
  E.Combat.update(s,.01);assert.equal(enemy.hp,startingHp-20,'no second hit before cooldown');
});

test('Roccapina re-evaluates coastal transport and preserves resident origin on death',()=>{
 const {E,s,cast,deploy}=fixture(),u=deploy();const position=(E.Config.maritime.waterRanges.red.min+E.Config.maritime.waterRanges.red.max)/2;u.position=position;u.waterTransport='barque';u.transportHomeId=s.players.red.villages[0].id;
 s.players.red.villages[1].biome='littoral';
 cast('lion-roccapina',{playerId:'red',lane:1});
 assert.equal(u.waterTransport,null);assert.equal(u.originLane,0);assert.equal(u.position,position);
 const population=s.players.red.villages[0].population,otherPopulation=s.players.red.villages[1].population;
 E.Combat.update(s,.01);
 assert.equal(u.drowned,true);assert.equal(s.players.red.villages[0].population,population-1);assert.equal(s.players.red.villages[1].population,otherPopulation);
});
test('legend levels strengthen the numbers of the caster only (designer decision of 29 November 2026)',()=>{
  const {E,s,cast,kill}=fixture();
  s.players.red.legendLevels={'l-orcu':4,'u-fullettu':2,'u-diavulu':3,'squadra-arozza':4};
  cast('l-orcu',{playerId:'red',lane:0});cast('l-orcu',{playerId:'blue',lane:1},'blue');
  const [red,blue]=['red','blue'].map(id=>s.units.find(u=>u.isLegend&&u.ownerId===id&&u.mythologyLegendId==='l-orcu'));
  assert.deepEqual([red.maxHp,red.damage,red.speed],[260,39,E.Config.reinforcementPowers.orcuSpeed],'Niveau 4 : +30 % de PV et de dégâts, vitesse inchangée');
  assert.deepEqual([blue.maxHp,blue.damage],[200,30],'Sans collection : valeurs de base');
  for(let step=0;step<6;step++) assert.equal(cast('u-fullettu',{playerId:'red',lane:1,position:12+step*5,terrainOffset:.76,step}).accepted,true);
  assert.equal(s.units.filter(u=>u.mythologyLegendId==='u-fullettu'&&u.ownerId==='red').length,6,'Niveau 2 : 5 follets +10 % → 6');
  cast('u-diavulu',{lane:2},'red');
  assert.equal(s.players.blue.villages[2].burn.casterId,'red');
  assert.equal(E.MythologyEffects.power(s,'red','u-diavulu').burnTickDamage,7,'Brûlure niveau 3 : 6 × 1,2 → 7 par seconde, appliqué à chaque tic');
  kill();s.elapsed=70;
  assert.equal(E.MythologyEffects.quote(s,'red','squadra-arozza',{}).allowed,true,'Squadra niveau 4 : fenêtre de 78 s au lieu de 60 s');
  assert.equal(E.MythologyEffects.quote(s,'blue','squadra-arozza',{}).allowed,false);
});

// ── Revue du 2 décembre 2026 : brouillard d'I Lacramanti, A Signadora, invocations dans son propre camp ──────────
test('I Lacramanti hides the whole caster territory from the enemy for one minute, never from its own camp',()=>{
  const {E,s,cast,deploy}=fixture(),M=E.MythologyEffects,red=s.players.red.villages[0];
  const guard=deploy();guard.position=20;guard.stance='defense';
  const raider=deploy('red',1);raider.position=70; // partie à l'attaque, dans le territoire bleu
  const visitor=deploy('blue');visitor.position=30; // troupe bleue entrée chez le rouge
  s.players.blue.revealEnemyStats=true;
  assert.equal(M.canSeeStats(s,'blue','red'),true);
  assert.equal(cast('i-lacrimenti',{}).accepted,true,'Lancé sans viser, sur tout le camp');
  assert.equal(s.players.red.fogUntil,s.elapsed+60);
  for(const village of s.players.red.villages){
    assert.deepEqual([M.vision(s,'blue',village).people,M.vision(s,'blue',village).all,M.vision(s,'blue',village).fog],[false,false,true]);
    assert.equal(M.vision(s,'red',village).people,true,'Son camp voit tout');
    assert.equal(M.residentVisible(s,'blue',village,village.residents[0]),false);
  }
  assert.equal(M.unitVisible(s,'blue',guard),false,'Troupe rouge cachée dans son territoire');
  assert.equal(M.unitVisible(s,'blue',raider),true,'Une troupe partie à l’attaque sort du brouillard');
  assert.equal(M.unitVisible(s,'blue',visitor),true,'Les troupes bleues restent visibles pour leur camp');
  assert.equal(M.unitVisible(s,'red',guard),true);
  assert.equal(M.canSeeStats(s,'blue','red'),false,'Même l’Œil de Sainte-Lucie ne voit pas à travers');
  assert.equal(M.canSeeStats(s,'red','red'),true);
  assert.equal(M.pointHidden(s,'blue',{position:20}),true);assert.equal(M.pointHidden(s,'blue',{position:80}),false);
  assert.equal(M.vision(s,'red',s.players.blue.villages[0]).people,true,'Le camp bleu n’est pas embrumé');
  s.elapsed=59.99;assert.equal(M.unitVisible(s,'blue',guard),false);
  s.elapsed=60;assert.equal(M.unitVisible(s,'blue',guard),true,'Le brouillard dure une minute');
  assert.equal(M.canSeeStats(s,'blue','red'),true);
  assert.equal(red.residents.length>0,true);
});
test('I Lacramanti lasts longer with the legend level and a new cast extends the fog',()=>{
  const {E,s,cast}=fixture();
  s.players.red.legendLevels={'i-lacrimenti':4};cast('i-lacrimenti',{});assert.equal(s.players.red.fogUntil,78,'Niveau 4 : +30 %');
  s.elapsed=30;cast('i-lacrimenti',{});assert.equal(s.players.red.fogUntil,108);assert.equal(s.players.red.fogStartedAt,0,'Le brouillard continue sans repartir de zéro');
});
test('A Signadora removes every active enemy enchantment against her camp',()=>{
  const {E,s,cast,deploy}=fixture(),M=E.MythologyEffects;
  assert.equal(cast('i-signadori',{}).accepted,false,'Rien à retirer : refus');
  assert.equal(M.quote(s,'red','i-signadori',{}).reason,'Aucun effet à retirer dans votre camp.');
  const unit=deploy();unit.position=10;
  const resident=s.players.red.villages[1].residents.find(r=>!r.unitId);
  const marked=E.BadOmen.characters(s).filter(t=>t.ownerId==='red'&&(t.entity===unit||t.entity===resident));
  for(const target of marked)E.BadOmen.applyMark(s,target,'blue');
  const blueTarget=E.BadOmen.characters(s).find(t=>t.ownerId==='blue'&&t.kind==='resident');E.BadOmen.applyMark(s,blueTarget,'red');
  cast('i-lacrimenti',{},'blue');cast('oeil-sainte-lucie',{},'blue');cast('a-stregha',{playerId:'red',lane:1},'blue');
  cast('u-diavulu',{lane:2},'blue');
  cast('a-stregha',{playerId:'blue',lane:0},'red');s.players.red.fogUntil=s.elapsed+60;
  assert.deepEqual([...new Set(M.enchantmentsAgainst(s,'red').map(item=>item.kind))].sort(),['burn','curse','eye','fog','omen']);
  assert.equal(cast('i-signadori',{}).accepted,true);
  assert.equal(M.fogActive(s,'blue'),false,'Brouillard adverse dissipé');
  assert.equal(s.players.blue.revealEnemyStats,false,'Œil de Sainte-Lucie adverse fermé');
  assert.equal(M.productionMultiplier(s,s.players.red.villages[1]),1,'Malédiction levée');
  assert.equal(M.isBurned(s,s.players.red.villages[2]),false,'Feu de U Diavule éteint chez elle');
  assert.equal(M.isBurned(s,s.players.blue.villages[2]),true,'Le feu continue chez l’adversaire');
  assert.equal(unit.badOmen,undefined);assert.equal(resident.badOmen,undefined);
  assert.equal(s.players.red.villages[0].residents.find(r=>r.id===unit.residentId).badOmen,undefined,'Marque retirée aussi de l’habitant déployé');
  assert.equal(E.BadOmen.markOf(s,blueTarget)?.ownerId,'red','Ses propres marques sur l’adversaire restent');
  assert.equal(M.productionMultiplier(s,s.players.blue.villages[0]),.5,'Sa propre malédiction sur l’adversaire reste');
  assert.equal(M.fogActive(s,'red'),true,'Son propre brouillard reste');
  assert.match(s.logs[1],/A Signadora retire : .*brouillard/);
  assert.deepEqual([...s.mythology.cleanses.at(-1).kinds].sort(),['burn','curse','eye','fog','omen']);
  assert.equal(cast('i-signadori',{}).accepted,false,'Plus rien à retirer');
});
test('each camp can extinguish U Diavule independently, including the caster’s own fire',()=>{
  const {E,s,cast,deploy}=fixture(), M=E.MythologyEffects;
  const redVillage=s.players.red.villages[0], blueVillage=s.players.blue.villages[0];
  const red=deploy('red'), blue=deploy('blue');
  red.position=20; blue.position=80;
  for(const unit of [red,blue]) unit.hp=unit.maxHp=1000;
  assert.equal(cast('u-diavulu',{lane:0},'red').accepted,true);
  assert.ok(M.isBurned(s,redVillage) && M.isBurned(s,blueVillage));
  s.elapsed=1; M.updateBurns(s);
  assert.deepEqual([red.hp,blue.hp],[984,984]);
  assert.equal(cast('i-signadori',{},'red').accepted,true,'Le feu du Diable allié suffit pour jouer A Signadora');
  assert.equal(M.isBurned(s,redVillage),false);
  assert.equal(M.isBurned(s,blueVillage),true);
  assert.equal(E.Crops.canPlace(s,'red',0,2,'ble'),true);
  assert.equal(E.Crops.canPlace(s,'blue',0,2,'ble'),false);
  s.elapsed=2; M.updateBurns(s);
  assert.deepEqual([red.hp,blue.hp],[984,978],'Seul le feu bleu inflige encore des dégâts');
  assert.equal(cast('i-signadori',{},'blue').accepted,true);
  assert.equal(M.isBurned(s,blueVillage),false);
  s.elapsed=3; M.updateBurns(s);
  assert.deepEqual([red.hp,blue.hp],[984,978]);
});
test('summoning legends only appear in the caster territory (designer decision of 2 December 2026)',()=>{
  const {E,s,cast,kill}=fixture();kill();
  for(const id of ['l-orcu','lion-roccapina','u-mazzeru','u-surpatore','u-lupu-mannaru','anima-in-pena','u-fullettu']){
    const legend=E.Mythology.get(id);
    assert.equal(legend.gameplay.targetMode,'allied-region',id);
    assert.ok(E.MythologyEffects.targets(s,'red',id).every(target=>target.playerId==='red'),id);
    assert.equal(E.MythologyEffects.quote(s,'red',id,{playerId:'blue',lane:0}).reason,'Cible invalide.',id);
  }
  assert.equal(cast('l-orcu',{playerId:'blue',lane:0}).accepted,false);
  assert.equal(cast('l-orcu',{playerId:'red',lane:2}).accepted,true);
  const orcu=s.units.find(u=>u.mythologyLegendId==='l-orcu');assert.ok(orcu.position<50,'L’Orcu apparaît dans son territoire');
});
