/* Ride along: the game. Picks a ride, runs it, shows and speaks the cues. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const { RIDES, cueFor } = window.RideData;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const store = {
    get(k, d) { try { const v = localStorage.getItem('ra.' + k); return v === null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('ra.' + k, v); } catch (e) { /* private mode */ } }
  };

  const world = window.RideWorld.create($('stage'));
  if (!world) { $('start').hidden = true; $('nogl').hidden = false; return; }

  /* ---------- State ---------- */
  let ride = RIDES.find((r) => r.id === store.get('ride', 'sunset')) || RIDES[0];
  let tk = null, mode = 'gentle'; // gentle is always the default, on purpose
  let soundOn = store.get('sound', '1') === '1', voiceOn = store.get('voice', '1') === '1';
  let running = false, paused = false, d = 0, v = 4, hRef = 3, lastSeg = -1, preppedFor = -1, lastT = 0, clack = 0;
  const STOP_AT = 13; // where the car stops, this far before the end of the line: behind the car in front
  let dwell = 0, hudAt = 0;
  let ridesInARow = 0, lastCueKey = '', slow = 0, frames = 0, wake = null;
  const listeners = [];
  const emit = () => { const s = state(); listeners.forEach((f) => f(s)); };

  /* ---------- Sound, made in the browser: no files ---------- */
  let ac = null, wind = null, windFilter = null;
  function audio() {
    if (ac) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), data = b.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = b; src.loop = true;
      windFilter = ac.createBiquadFilter(); windFilter.type = 'lowpass'; windFilter.frequency.value = ride.theme.sound.wind;
      wind = ac.createGain(); wind.gain.value = 0;
      src.connect(windFilter).connect(wind).connect(ac.destination); src.start();
    } catch (e) { ac = null; }
  }
  function tone(freq, dur, type, vol, at) {
    if (!ac || !soundOn) return;
    const t = ac.currentTime + (at || 0), os = ac.createOscillator(), g = ac.createGain();
    os.type = type || 'sine'; os.frequency.value = freq;
    g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    os.connect(g).connect(ac.destination); os.start(t); os.stop(t + dur);
  }
  const chime = () => { tone(660, 0.5); tone(880, 0.6, 'sine', 0.1, 0.12); };
  const quiet = () => { if (wind) wind.gain.value = 0; };

  /* ---------- Spoken cues ----------
     Recorded clips win when the folder has them (voice/index.json), otherwise the screen's own
     voice is used. TV sticks often have no voice of their own, so they need the clips. */
  let clips = null, clipAudio = null;
  const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const hasSynth = 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  const canSpeak = () => !!clips || hasSynth;
  fetch('voice/index.json').then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && typeof j === 'object') { clips = j; paintToggles(); } }).catch(() => {});
  function say(text) {
    if (!text || !soundOn || !voiceOn) return;
    const file = clips && clips[slug(text)];
    if (file) {
      try { if (clipAudio) clipAudio.pause(); clipAudio = new Audio('voice/' + file); clipAudio.play().catch(() => {}); } catch (e) { /* no audio */ }
    } else if (hasSynth) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/…/g, '.'));
        u.rate = 0.95; u.pitch = 1.15; u.lang = 'en-US';
        speechSynthesis.speak(u);
      } catch (e) { /* no voice */ }
    }
  }
  const hush = () => { try { if (hasSynth) speechSynthesis.cancel(); if (clipAudio) clipAudio.pause(); } catch (e) { /* nothing playing */ } };

  /* ---------- The cue card ---------- */
  const ARROW = '<path d="M50 12 L84 52 H62 V88 H38 V52 H16 Z" fill="#1c1230"/>';
  const ICONS = {
    up: [ARROW, 0], right: [ARROW, 90], down: [ARROW, 180], left: [ARROW, 270],
    dot: ['<circle cx="50" cy="50" r="22" fill="#1c1230"/>', 0],
    wave: ['<path d="M10 58 Q22 34 34 58 T58 58 T82 58" fill="none" stroke="#1c1230" stroke-width="12" stroke-linecap="round"/>', 0],
    sway: ['<path d="M8 50 L30 28 V42 H70 V28 L92 50 L70 72 V58 H30 V72 Z" fill="#1c1230"/>', 0],
    arch: ['<path d="M18 86 V50 A32 32 0 0 1 82 50 V86" fill="none" stroke="#1c1230" stroke-width="13" stroke-linecap="round"/>', 0]
  };
  let iconNow = '';
  function setIcon(k) {
    if (k === iconNow) return; iconNow = k;
    const svg = $('arrow'); svg.innerHTML = ICONS[k][0]; svg.style.transform = ICONS[k][1] ? `rotate(${ICONS[k][1]}deg)` : '';
  }
  let cueNow = null, ringTo = 0;
  function showCue(seg, now, count, frac) {
    const c = cueFor(ride, ride.track[seg].k), el = $('cue');
    const key = seg + '|' + now + '|' + count;
    ringTo = 289 * (1 - frac);
    if (key === lastCueKey) return;
    lastCueKey = key;
    el.classList.remove('hide'); el.classList.toggle('now', now);
    const kid = now ? c.kid : 'Get ready: ' + c.kid.replace(/[!…]/g, '').replace(/^./, (m) => m.toLowerCase());
    $('kid').textContent = kid; $('parent').innerHTML = c.parent; setIcon(c.icon);
    $('count').textContent = count || ''; $('arrow').style.opacity = count ? 0 : 1;
    cueNow = { kid, parent: c.parent.replace(/<[^>]+>/g, ''), now, count };
    emit();
  }

  /* ---------- Picking a ride ---------- */
  let chips = [];
  function loadRide(r) {
    ride = r; store.set('ride', r.id);
    tk = world.load(r);
    if (windFilter) windFilter.frequency.value = r.theme.sound.wind;
    $('rideName').textContent = r.name;
    $('track').querySelectorAll('.chip').forEach((c) => c.remove());
    $('track').insertAdjacentHTML('afterbegin', r.track.map((s, i) => `<div class="chip" style="flex:${tk.segStart[i + 1] - tk.segStart[i]}">${cueFor(r, s.k).short}</div>`).join(''));
    chips = [...$('track').querySelectorAll('.chip')];
    document.querySelectorAll('.ride').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === r.id)));
    pose();
  }
  /* resting view behind the menu: the top of the first hill when there is one */
  function pose() { world.place(ride.track[1].k === 'climb' ? tk.segStart[2] - 2 : 8, reduce); }

  $('rides').innerHTML = RIDES.map((r) => `<button class="ride" data-id="${r.id}" aria-pressed="false"><span class="sw" style="background:linear-gradient(180deg,${r.swatch.join(',')})"></span><span>${r.name}<small>${r.blurb}</small></span></button>`).join('');
  $('rides').addEventListener('click', (e) => {
    const b = e.target.closest('.ride'); if (!b) return;
    selectRide(b.dataset.id); $('go').focus();
  });
  function selectRide(id) {
    const r = RIDES.find((x) => x.id === id); if (!r || running) return false;
    if (r !== ride) loadRide(r);
    emit(); return true;
  }

  /* ---------- Ride controls ---------- */
  function reset() { dwell = 0; hudAt = 0; d = 0; v = 4; hRef = ride.y0 || 3; lastSeg = -1; preppedFor = -1; lastCueKey = ''; slow = frames = 0; chips.forEach((c) => (c.className = 'chip')); }
  let pinRun = 0;
  const measure = () => { pinRun = Math.max(0, $('track').clientWidth - 16); };
  addEventListener('resize', measure);
  function show(menu, end, hud) { $('start').hidden = !menu; $('end').hidden = !end; $('hudTop').hidden = $('hudBottom').hidden = !hud; $('pausedCard').hidden = true; }
  function begin() {
    audio(); if (ac && ac.state === 'suspended') ac.resume();
    reset(); show(false, false, true); measure();
    const from = Number(new URLSearchParams(location.search).get('from')); // ?from=0.9 starts near the end, for testing
    if (from > 0 && from < 1) { d = tk.total * from; hRef = Math.max(hRef, world.y()); }
    running = true; paused = false; $('pause').textContent = 'Pause'; $('pause').focus();
    lastT = performance.now();
    try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => (wake = w)).catch(() => {}); } catch (e) { /* older screens */ }
    emit();
  }
  function leave() { running = false; paused = false; quiet(); hush(); $('cue').classList.add('hide'); cueNow = null; if (wake) { wake.release().catch(() => {}); wake = null; } }
  function finish() {
    leave(); ridesInARow++;
    const calm = ridesInARow >= 3;
    $('endTitle').innerHTML = calm ? 'Three <span>rides!</span>' : 'What a <span>ride!</span>';
    $('endLead').textContent = calm ? 'That was a lot of fun. Maybe a cuddle and something calm now?' : 'Big hug at the station. Again, or time for something calm?';
    show(false, true, false); (calm ? $('menu') : $('again')).focus();
    tone(523, 0.4); tone(659, 0.4, 'sine', 0.1, 0.15); tone(784, 0.7, 'sine', 0.1, 0.3);
    emit();
  }
  function stop() { // straight back to the menu, any time
    leave(); reset(); pose(); show(true, false, false); if (ridesInARow >= 3) ridesInARow = 0; $('go').focus(); emit();
  }
  function togglePause() {
    if (!running) return;
    paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; $('pausedCard').hidden = !paused;
    quiet(); if (paused) hush(); lastT = performance.now(); emit();
  }
  function setMode(m) {
    mode = m === 'big' ? 'big' : 'gentle';
    $('mGentle').setAttribute('aria-pressed', String(mode === 'gentle')); $('mBig').setAttribute('aria-pressed', String(mode === 'big'));
    emit();
  }
  function paintToggles() {
    $('snd').textContent = soundOn ? 'Sound on' : 'Sound off'; $('snd').setAttribute('aria-pressed', String(soundOn));
    const can = canSpeak();
    $('voice').disabled = !can || !soundOn;
    $('voice').textContent = !can ? 'No spoken cues on this screen' : voiceOn ? 'Spoken cues on' : 'Spoken cues off';
    $('voice').setAttribute('aria-pressed', String(can && voiceOn && soundOn));
  }
  function setSound(on) { soundOn = !!on; store.set('sound', soundOn ? '1' : '0'); if (!soundOn) { quiet(); hush(); } paintToggles(); emit(); }

  $('go').onclick = begin; $('again').onclick = begin;
  $('menu').onclick = stop; $('stop').onclick = stop; $('pause').onclick = togglePause;
  $('mGentle').onclick = () => setMode('gentle'); $('mBig').onclick = () => setMode('big');
  $('snd').onclick = () => setSound(!soundOn);
  $('voice').onclick = () => { voiceOn = !voiceOn; store.set('voice', voiceOn ? '1' : '0'); paintToggles(); if (voiceOn) { audio(); say('Up we go!'); } };

  /* ---------- Remote and keyboard ---------- */
  const embedded = window.parent !== window;
  function back() { // returns true when it did something here
    if (running) { stop(); return true; }
    if (!$('end').hidden) { stop(); return true; }
    if (embedded) window.parent.postMessage({ type: 'ride-along:exit' }, '*');
    return false;
  }
  function moveFocus(dir) {
    const all = [...document.querySelectorAll('button')].filter((b) => !b.disabled && b.getClientRects().length);
    const cur = document.activeElement;
    if (!all.includes(cur)) { if (all[0]) all[0].focus(); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const b of all) {
      if (b === cur) continue;
      const r = b.getBoundingClientRect(), dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay;
      const along = dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
      const across = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
      if (along <= 4) continue;
      const score = along + across * 2.5;
      if (score < bs) { bs = score; best = b; }
    }
    if (best) best.focus();
  }
  addEventListener('keydown', (e) => {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); moveFocus(k.slice(5).toLowerCase()); return; }
    if (k === 'Escape' || k === 'Backspace' || k === 'BrowserBack' || k === 'GoBack') { if (back()) e.preventDefault(); return; }
    if (k === 'MediaPlayPause' || ((k === ' ' || k === 'Enter') && running && document.activeElement.tagName !== 'BUTTON')) { e.preventDefault(); togglePause(); }
  });
  /* When Ride along is shown inside another app (Orangevie TV), that app passes Back along. */
  addEventListener('message', (e) => { if (e.data && e.data.type === 'ride-along:back') back(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && running && !paused) togglePause(); });

  /* ---------- Loop ---------- */
  function tick(now) {
    requestAnimationFrame(tick);
    const raw = (now - lastT) / 1000, dt = Math.min(0.05, raw); lastT = now;
    if (running && !paused) {
      const ci = world.index(), seg = tk.SEG[ci], k = ride.track[seg].k, y = world.y(), gentle = mode === 'gentle', mul = gentle ? 0.55 : 0.8;
      hRef = Math.max(hRef, y);
      let target;
      if (k === 'climb') target = (ride.theme.climbV || 5.5) * (gentle ? 0.85 : 1);
      else if (k === 'brake') target = Math.max(0.35, Math.min(3, (tk.total - STOP_AT - d) * 0.3)); // ease to a stop at the platform
      else if (k === 'start') target = 4 * (gentle ? 0.85 : 1);
      else target = Math.max(6, Math.sqrt(2 * 9.8 * Math.max(0, hRef + 1 - y)) * mul);
      v += (target - v) * Math.min(1, dt * 1.6);
      d += v * dt;
      /* cues: count down the three seconds before each move, then show it */
      const next = seg + 1, tNext = next < ride.track.length ? (tk.segStart[next] - d) / v : 99;
      if (next < ride.track.length && tNext < 3) {
        showCue(next, false, Math.ceil(tNext), 1 - tNext / 3);
        if (preppedFor !== next) { preppedFor = next; say(cueFor(ride, ride.track[next].k).prep); }
      } else showCue(seg, true, 0, 1);
      if (seg !== lastSeg) {
        if (lastSeg >= 0) chime();
        say(cueFor(ride, k).kid);
        chips.forEach((c, i) => (c.className = 'chip' + (i < seg ? ' done' : i === seg ? ' on' : '')));
        lastSeg = seg;
      }
      /* the little progress pin and countdown ring only need ten updates a second */
      if (now - hudAt > 100) { hudAt = now; $('pin').style.transform = `translateX(${(Math.min(1, d / tk.total) * pinRun).toFixed(1)}px)`; $('ring').style.strokeDashoffset = ringTo.toFixed(0); }
      if (ac && soundOn) {
        const snd = ride.theme.sound.climb;
        wind.gain.value = k === 'climb' && snd === 'rumble' ? 0.3 : Math.min(0.35, Math.max(0, (v - 5) / 40));
        if (k === 'climb' && snd !== 'none' && snd !== 'rumble') {
          clack += dt;
          if (clack > (snd === 'chug' ? 0.36 : 0.24)) { clack = 0; if (snd === 'chug') tone(95, 0.12, 'triangle', 0.12); else tone(180, 0.05, 'square', 0.05); }
        }
      }
      /* a TV stick that cannot keep up gets a softer picture */
      frames++; if (raw > 0.036) slow++;
      if (frames >= 90) { if (slow > 45) world.easeOff(); frames = slow = 0; }
      /* stopped at the platform: a few seconds to wave at everyone, then the end card */
      if (d >= tk.total - STOP_AT - 0.3) { d = tk.total - STOP_AT - 0.3; v = 0; quiet(); dwell += dt; if (dwell > 3.5) finish(); }
    }
    if (running) world.place(d, reduce);
    world.update(now / 1000);
    world.render();
  }

  /* ---------- For the phone remote and for apps that embed Ride along ---------- */
  function state() { return { ride: ride.id, mode, running, paused, sound: soundOn, cue: running ? cueNow : null }; }
  window.RideAlong = {
    state, rides: RIDES.map((r) => ({ id: r.id, name: r.name })),
    start(id) { if (running) return; if (id) selectRide(id); begin(); },
    pause: togglePause, stop, setMode, setSound, selectRide, back,
    onChange(f) { listeners.push(f); }
  };

  loadRide(ride); setMode('gentle'); paintToggles();
  requestAnimationFrame((t) => { lastT = t; tick(t); });
  $('go').focus();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    try { navigator.serviceWorker.register('sw.js').catch(() => {}); } catch (e) { /* no offline support here */ }
  }
})();
