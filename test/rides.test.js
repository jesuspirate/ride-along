'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { RIDES, CUES, cueFor, spokenLines } = require('../js/rides.js');
const { buildTrack } = require('../js/track.js');
const { createServer } = require('../server.js');

test('there are four rides and each has every cue it needs', () => {
  assert.deepStrictEqual(RIDES.map((r) => r.id), ['sunset', 'mountain', 'rocket', 'ocean']);
  for (const r of RIDES) {
    assert.strictEqual(r.track[0].k, 'start');
    assert.strictEqual(r.track.at(-1).k, 'brake');
    for (const s of r.track) {
      assert.ok(CUES[s.k], `${r.id}: unknown move ${s.k}`);
      const c = cueFor(r, s.k);
      assert.ok(c.kid && c.parent && c.icon, `${r.id}/${s.k} is missing words`);
    }
  }
});

test('tracks stay above the ground, never tip far, and last about a minute', () => {
  for (const r of RIDES) {
    const tk = buildTrack(r);
    assert.ok(Math.min(...tk.P.map((p) => p.y)) >= 2.5, `${r.id} dips too low`);
    assert.ok(Math.max(...tk.ROLL.map(Math.abs)) <= 0.55, `${r.id} banks too far`);
    assert.ok(tk.total > 380 && tk.total < 620, `${r.id} is ${tk.total} long`);
    assert.strictEqual(tk.segStart.length, r.track.length + 1);
    // every move leaves at least a moment to get ready
    r.track.forEach((s) => assert.ok(s.len >= 8, `${r.id}/${s.k} is too short`));
  }
});

test('left and right turn the way they say', () => {
  for (const r of RIDES) for (const s of r.track) {
    if (s.k === 'left') assert.ok(s.turn < 0, `${r.id} left`);
    if (s.k === 'right') assert.ok(s.turn > 0, `${r.id} right`);
    if (s.k === 'climb') assert.ok(s.dh > 0, `${r.id} climb`);
    if (s.k === 'drop') assert.ok(s.dh < 0, `${r.id} drop`);
  }
});

test('spoken lines are plain words', () => {
  const lines = spokenLines();
  assert.ok(lines.length > 20);
  for (const l of lines) assert.ok(!/[<>]/.test(l), l);
});

test('the relay passes a phone press to the TV and serves only the app files', async () => {
  const server = createServer();
  await new Promise((r) => server.listen(0, r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const open = () => new Promise((resolve) => {
    const got = [];
    const req = http.get(base + '/api/room/ABCDE/events', (res) => {
      res.setEncoding('utf8');
      res.on('data', (chunk) => { for (const line of chunk.split('\n')) if (line.startsWith('data: ')) got.push(JSON.parse(line.slice(6))); });
      setTimeout(() => resolve({ got, req }), 80);
    });
  });
  try {
    assert.strictEqual((await (await fetch(base + '/api/ping')).json()).app, 'ride-along');
    const tv = await open(), phone = await open();
    const phoneId = phone.got.find((m) => m.t === 'hello').id;
    const sent = await fetch(`${base}/api/room/ABCDE/send?from=${phoneId}`, { method: 'POST', body: JSON.stringify({ t: 'cmd', a: 'start' }) });
    assert.strictEqual(sent.status, 200);
    await new Promise((r) => setTimeout(r, 80));
    assert.ok(tv.got.some((m) => m.t === 'cmd' && m.a === 'start'), 'TV got the press');
    assert.ok(!phone.got.some((m) => m.t === 'cmd'), 'the phone does not hear itself');
    assert.strictEqual((await fetch(`${base}/api/room/ABCDE/send?from=nobody`, { method: 'POST', body: '{}' })).status, 404);
    assert.strictEqual((await fetch(base + '/server.js')).status, 404);
    assert.strictEqual((await fetch(base + '/js/../server.js')).status, 404);
    assert.strictEqual((await fetch(base + '/')).status, 200);
    tv.req.destroy(); phone.req.destroy();
  } finally { server.closeAllConnections?.(); server.close(); }
});
