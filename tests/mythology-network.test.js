'use strict';
const assert = require('node:assert/strict'), { spawn } = require('node:child_process');
const port = 8893, delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function run() {
  const server = spawn(process.execPath, ['server.js'], { env: { ...process.env, PORT: String(port) }, stdio: 'ignore' });
  const sockets = [];
  async function connect() {
    const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`); sockets.push(socket);
    const messages = [], waiters = [];
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data); messages.push(message);
      for (const waiter of [...waiters]) if (waiter.predicate(message)) { clearTimeout(waiter.timeout); waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(message); }
    });
    await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
    return { messages, send: message => socket.send(JSON.stringify(message)), next(predicate) {
      return new Promise((resolve, reject) => { const waiter = { predicate, resolve, timeout: setTimeout(() => reject(new Error('Missing server message')), 5000) }; waiters.push(waiter); });
    }};
  }
  try {
    let ready = false;
    for (let i = 0; i < 40 && !ready; i++) { try { ready = (await fetch(`http://127.0.0.1:${port}/`)).ok; } catch (_) { await delay(50); } }
    assert.ok(ready);
    const host = await connect(); let pending = host.next(m => m.type === 'created'); host.send({ type: 'create' }); const created = await pending;
    const guest = await connect(); pending = guest.next(m => m.type === 'joined'); guest.send({ type: 'join', code: created.code }); await pending;
    let red = host.next(m => m.type === 'mythology' && m.view.pending), blue = guest.next(m => m.type === 'mythology' && m.view.pending);
    const state = { phase: 'running', paused: false, elapsed: 0, reinforcementEpoch: 'network-one' };
    host.send({ type: 'state', state }); red = (await red).view; blue = (await blue).view;
    assert.equal(red.playerId, 'red'); assert.equal(blue.playerId, 'blue');
    assert.ok(host.messages.filter(m => m.type === 'mythology').every(m => m.view.playerId === 'red'));
    assert.ok(guest.messages.filter(m => m.type === 'mythology').every(m => m.view.playerId === 'blue'));
    assert.ok(host.messages.every(m => !JSON.stringify(m).includes(blue.pending.id)), 'Host receives neither blue offer nor blue selection');
    assert.ok(guest.messages.every(m => !JSON.stringify(m).includes(red.pending.id)), 'Guest receives neither red offer nor red selection');
    const reject = async message => { const result = host.next(m => m.type === 'mythology' && m.accepted === false); host.send(message); return result; };
    assert.equal((await reject({ type: 'mythology-select', playerId: 'blue', epoch: blue.epoch, offerId: blue.pending.id, legendId: blue.pending.legendIds[0] })).reason, 'offer-unavailable');
    assert.equal((await reject({ type: 'mythology-select', epoch: red.epoch, offerId: red.pending.id, legendId: 'not-a-legend' })).reason, 'legend-not-offered');
    const forged = host.next(m => m.type === 'error'); host.send({ type: 'join', code: created.code }); await forged;
    const redQueue = host.next(m => m.type === 'mythology' && m.view.pendingCount === 3);
    const blueQueue = guest.next(m => m.type === 'mythology' && m.view.pendingCount === 3);
    state.elapsed = 240; host.send({ type: 'state', state });
    const redAccumulated = (await redQueue).view, blueAccumulated = (await blueQueue).view;
    assert.equal(redAccumulated.pending.id, red.pending.id); assert.equal(blueAccumulated.pending.id, blue.pending.id);
    assert.deepEqual(blueAccumulated.queue.map(p => p.availableAt), [0, 120, 240]);
    assert.ok(host.messages.filter(m => m.type === 'mythology').every(m => m.view.queue.every(p => p.id.includes(':red:'))));
    let result = guest.next(m => m.type === 'mythology' && m.accepted === false);
    guest.send({ type: 'mythology-select', epoch: blue.epoch, offerId: blueAccumulated.queue[1].id, legendId: blueAccumulated.queue[1].legendIds[0] });
    assert.equal((await result).reason, 'offer-unavailable', 'Only the oldest offer can be consumed');
    const request = { type: 'mythology-select', epoch: blue.epoch, offerId: blue.pending.id, legendId: blue.pending.legendIds.find(id => id !== 'u-fullettu') };
    const publicStock = host.next(m => m.type === 'mythology' && m.view.publicPlayers?.blue.count === 1);
    result = guest.next(m => m.type === 'mythology' && m.accepted === true); guest.send(request); const selected = await result;
    const publicBlue = (await publicStock).view.publicPlayers.blue;
    assert.deepEqual(Object.keys(publicBlue).sort(), ['colors','count','pendingColors']);assert.equal(publicBlue.colors.length,1);
    assert.match(publicBlue.colors[0],/^#[0-9a-f]{6}$/i);
    assert.equal(publicBlue.pendingColors.length,2);assert.equal(publicBlue.pendingColors[0].length,2);assert.ok(publicBlue.pendingColors.flat().every(color=>/^#[0-9a-f]{6}$/i.test(color)));
    assert.equal(selected.view.selections.length, 1); assert.equal(selected.view.selections[0].status, 'awaiting-activation');
    assert.ok(selected.view.queue.every(offer=>!offer.legendIds.includes(request.legendId)), 'The relay removes the chosen legend from all queued offers of its owner');
    assert.equal(selected.view.pendingCount, 2); assert.equal(selected.view.pending.id, blueAccumulated.queue[1].id);
    result = guest.next(m => m.type === 'mythology' && m.accepted === false); guest.send(request); assert.equal((await result).reason, 'offer-unavailable');
    assert.ok(host.messages.filter(m => m.type === 'mythology').every(m =>
      m.view.playerId === 'red' && m.view.pending?.id !== blue.pending.id && m.view.selections.every(s => s.offerId !== blue.pending.id)));
    const next = selected.view.pending;
    result = guest.next(m => m.type === 'mythology' && m.accepted === true);
    guest.send({ type: 'mythology-select', epoch: blue.epoch, offerId: next.id, legendId: next.legendIds[1] });
    const second = (await result).view;
    assert.equal(second.pendingCount, 1); assert.equal(second.pending.id, blueAccumulated.queue[2].id);
    assert.equal(second.sequence, second.queue.length + second.selections.length);
    const publicMessage = guest.next(m => m.type === 'state' && m.state.elapsed === 240); host.send({ type: 'state', state });
    assert.deepEqual((await publicMessage).state, state, 'No private record is added to the public snapshot');
    // A guest cannot inject an execution or acknowledge its own activation.
    const executionCount = host.messages.filter(m => m.type === 'mythology-execute').length;
    guest.send({ type: 'mythology-execute', execution: { playerId: 'red', legendId: 'u-diavulu' } });
    // The genuine activation below provides an ordering barrier for the forged packet.
    const reserved = guest.next(m => m.type === 'mythology' && m.activation && m.accepted);
    const execution = host.next(m => m.type === 'mythology-execute');
    guest.send({ type: 'mythology-activate', epoch: blue.epoch, offerId: blue.pending.id, target: {} });
    const reservation = await reserved, trusted = (await execution).execution;
    assert.equal(reservation.view.selections[0].status, 'activation-pending');
    assert.equal(trusted.playerId, 'blue');assert.equal(trusted.legendId, request.legendId);
    assert.equal(host.messages.filter(m => m.type === 'mythology-execute').length, executionCount + 1);
    guest.send({ type: 'mythology-result', activationId: trusted.activationId, accepted: true });
    const retry = guest.next(m => m.type === 'mythology' && m.activation && m.accepted);
    const repeated = host.next(m => m.type === 'mythology-execute');
    guest.send({ type: 'mythology-activate', epoch: blue.epoch, offerId: blue.pending.id, target: { lane: 1 } });
    assert.equal((await retry).view.selections[0].status, 'activation-pending', 'Guest confirmation is ignored');
    assert.deepEqual((await repeated).execution, trusted, 'A retry keeps its original target and token');
    const confirmed = guest.next(m => m.type === 'mythology' && m.activation && m.view.selections[0].status === 'activated');
    const consumed = host.next(m => m.type === 'mythology' && m.view.publicPlayers?.blue.count === 1);
    host.send({ type: 'mythology-result', activationId: trusted.activationId, accepted: true });await confirmed;await consumed;
    const denied = guest.next(m => m.type === 'mythology' && m.activation && !m.accepted);
    guest.send({ type: 'mythology-activate', epoch: blue.epoch, offerId: blue.pending.id, target: {} });
    assert.equal((await denied).reason, 'selection-unavailable');
    result = guest.next(m => m.type === 'mythology' && m.view.epoch === null); host.send({ type: 'state', state: { ...state, phase: 'setup', elapsed: 0 } }); await result;
    red = host.next(m => m.type === 'mythology' && m.view.epoch === 'network-two');
    blue = guest.next(m => m.type === 'mythology' && m.view.epoch === 'network-two');
    host.send({ type: 'state', state: { ...state, reinforcementEpoch: 'network-two', elapsed: 0, players: {
      blue: { legendPool: ['u-fullettu'], legendLevels: { 'u-fullettu': 2 } }
    } } });
    const restarted = (await red).view;
    assert.equal(restarted.selections.length, 0); assert.equal(restarted.pendingCount, 1);
    const newBlue = (await blue).view;
    const picked = guest.next(m => m.type === 'mythology' && m.accepted && m.selection?.legendId === 'u-fullettu');
    guest.send({ type: 'mythology-select', epoch: newBlue.epoch, offerId: newBlue.pending.id, legendId: 'u-fullettu' });
    assert.equal((await picked).selection.placementTotal, 6);
    for (let step = 0; step < 6; step++) {
      const target = { playerId: 'blue', lane: 0, position: 72 + step, terrainOffset: .14, step };
      const forwarded = host.next(m => m.type === 'mythology-execute' && m.execution.target.step === step);
      guest.send({ type: 'mythology-activate', epoch: newBlue.epoch, offerId: newBlue.pending.id, target });
      const { execution } = await forwarded;
      assert.deepEqual(execution.target, target);
      const acknowledged = guest.next(m => m.type === 'mythology' && m.activation && m.view.selections[0]?.placed === step + 1);
      host.send({ type: 'mythology-result', activationId: execution.activationId, accepted: true });
      assert.equal((await acknowledged).view.selections[0].status, step < 5 ? 'awaiting-activation' : 'activated');
    }
    console.log('Renforts réseau : FIFO, activations et placement précis des follets de l’invité validés.');
  } finally { sockets.forEach(socket => socket.close()); server.kill(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
