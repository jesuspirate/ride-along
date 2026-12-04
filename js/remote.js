/* Ride along: lets a phone be the remote. Only shows up when the page is served by the
   little relay in server.js; on plain static hosting this quietly does nothing. */
(function () {
  'use strict';
  const app = window.RideAlong, card = document.getElementById('remoteCard');
  if (!app || !card || !window.EventSource) return;
  const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let code = '';
  try { code = sessionStorage.getItem('ra.room') || ''; } catch (e) { /* private mode */ }
  if (!/^[A-Z2-9]{5}$/.test(code)) {
    const r = new Uint8Array(5); crypto.getRandomValues(r);
    code = [...r].map((n) => ABC[n % ABC.length]).join('');
    try { sessionStorage.setItem('ra.room', code); } catch (e) { /* private mode */ }
  }
  const base = 'api/room/' + code;
  let me = '', peers = 0;
  const post = (msg) => { if (me && peers > 0) fetch(base + '/send?from=' + me, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) }).catch(() => {}); };

  fetch('api/ping').then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (!j || j.app !== 'ride-along') return;
    const url = new URL('remote.html?room=' + code, location.href).href;
    const qr = window.qrcode(0, 'M'); qr.addData(url); qr.make();
    document.getElementById('qr').innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    card.hidden = false;
    const es = new EventSource(base + '/events');
    es.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      if (m.t === 'hello') me = m.id;
      else if (m.t === 'peers') { peers = m.n - 1; document.getElementById('remoteOn').hidden = peers < 1; post({ t: 'state', s: app.state() }); }
      else if (m.t === 'cmd') {
        if (m.a === 'start') app.start(m.v);
        else if (m.a === 'pause') app.pause();
        else if (m.a === 'stop') app.stop();
        else if (m.a === 'ride') app.selectRide(m.v);
        else if (m.a === 'mode') app.setMode(m.v);
        else if (m.a === 'sound') app.setSound(!!m.v);
      }
    };
    app.onChange((s) => post({ t: 'state', s }));
  }).catch(() => {});
})();
