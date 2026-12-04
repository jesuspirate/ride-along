/* Ride along: the phone remote. Talks to the TV through the relay in server.js. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const code = (new URLSearchParams(location.search).get('room') || '').toUpperCase();
  const RIDES = window.RideData.RIDES;
  let me = '', s = null;
  if (!/^[A-Z2-9]{5}$/.test(code)) { $('status').textContent = 'Scan the code on the TV again to connect.'; return; }
  const base = 'api/room/' + code;
  const send = (a, v) => { if (me) fetch(base + '/send?from=' + me, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ t: 'cmd', a, v }) }).catch(() => {}); };

  $('rides').innerHTML = RIDES.map((r) => `<button class="ride" data-id="${r.id}" aria-pressed="false"><span class="sw" style="background:linear-gradient(180deg,${r.swatch.join(',')})"></span><span>${r.name}<small>${r.blurb}</small></span></button>`).join('');
  $('rides').onclick = (e) => { const b = e.target.closest('.ride'); if (b) send('ride', b.dataset.id); };
  $('go').onclick = () => send('start'); $('pause').onclick = () => send('pause'); $('stop').onclick = () => send('stop');
  $('mGentle').onclick = () => send('mode', 'gentle'); $('mBig').onclick = () => send('mode', 'big');
  $('snd').onclick = () => send('sound', !(s && s.sound));

  function paint(tv) {
    $('status').textContent = tv ? 'Connected to the TV.' : 'Waiting for the TV. Keep Ride along open on it.';
    const on = !!(tv && s);
    document.querySelectorAll('button').forEach((b) => (b.disabled = !on));
    if (!on) return;
    document.querySelectorAll('.ride').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.id === s.ride)); b.disabled = s.running; });
    $('go').disabled = s.running; $('pause').disabled = $('stop').disabled = !s.running;
    $('pause').textContent = s.paused ? 'Resume' : 'Pause';
    $('mGentle').setAttribute('aria-pressed', String(s.mode === 'gentle')); $('mBig').setAttribute('aria-pressed', String(s.mode === 'big'));
    $('snd').textContent = s.sound ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', String(s.sound));
    const c = s.cue;
    $('now').classList.toggle('live', !!(c && c.now));
    $('kid').textContent = c ? (c.count ? c.count + '  ' : '') + c.kid : s.running ? 'Here we go' : 'Pick a ride';
    $('parent').textContent = c ? c.parent : 'Then press Start when you are both sitting low and comfy.';
  }
  paint(false);
  const es = new EventSource(base + '/events');
  es.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch (err) { return; }
    if (m.t === 'hello') me = m.id;
    else if (m.t === 'peers') { if (m.n < 2) { s = null; paint(false); } }
    else if (m.t === 'state') { s = m.s; paint(true); }
  };
  es.onerror = () => { s = null; paint(false); };
})();
