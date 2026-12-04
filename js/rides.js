/* Ride along: the rides.
   A ride is a list of moves. The same list draws the track AND times the cues, so the
   picture and the instructions can never drift apart.

   Moves (k):
     start   flat roll out of the station
     climb   dh > 0, slow lift
     crest   short flat pause at the top
     drop    dh < 0
     left    turn < 0 (degrees)
     right   turn > 0 (degrees)
     bumps   amp (height) and n (how many)
     sway    gentle S-bends: sway (radians) and n
     tunnel  straight, with arches overhead
     brake   flat roll into the station
   len is the length of the move in track units (about a metre each). */
(function (root) {
  'use strict';

  // What the TV says for each move. `kid` is the big line, `parent` the small instruction,
  // `prep` is spoken three seconds before the move, `icon` picks the arrow.
  const CUES = {
    start: { kid: 'Ready?', parent: 'Hold them close, sit nice and low', prep: '', icon: 'dot', short: 'Go' },
    climb: { kid: 'Up we go!', parent: '<b>Lift</b> them slowly up', prep: 'Get ready to lift', icon: 'up', short: 'Up' },
    crest: { kid: 'Hold on…', parent: '<b>Pause</b> at the top', prep: '', icon: 'dot', short: '' },
    drop: { kid: 'Big drop!', parent: '<b>Swoop</b> down gently', prep: 'Get ready to swoop down', icon: 'down', short: 'Drop' },
    left: { kid: 'Lean left!', parent: '<b>Tilt</b> them to the left', prep: 'Get ready to lean left', icon: 'left', short: 'Left' },
    right: { kid: 'Lean right!', parent: '<b>Tilt</b> them to the right', prep: 'Get ready to lean right', icon: 'right', short: 'Right' },
    bumps: { kid: 'Bumpy bumps!', parent: 'Little <b>bounces</b>, soft and small', prep: 'Little bumps coming', icon: 'wave', short: 'Bumps' },
    sway: { kid: 'Wiggle wiggle!', parent: '<b>Sway</b> slowly side to side', prep: 'Get ready to sway', icon: 'sway', short: 'Sway' },
    tunnel: { kid: 'Into the tunnel!', parent: '<b>Cuddle</b> in close and duck down', prep: 'Tunnel coming, cuddle in', icon: 'arch', short: 'Tunnel' },
    brake: { kid: 'Slowing down…', parent: '<b>Big hug</b> at the station, wave hello', prep: '', icon: 'dot', short: 'Hug' }
  };

  const RIDES = [
    {
      id: 'sunset',
      name: 'Sunset coaster',
      blurb: 'A wooden coaster at golden hour',
      swatch: ['#2a1748', '#c4507a', '#ff9f6b'],
      y0: 3,
      theme: {
        sky: ['#2a1748', '#c4507a', '#ff9f6b'], fog: ['#ff9f6b', 60, 330], ground: '#4a2f4f',
        hemi: ['#ffd2a8', '#3a2140', 0.95], light: ['#ffb27a', 0.7],
        sun: { kind: 'striped', at: [-260, 70, -520], size: 150 },
        rail: '#fff1dc', tie: '#3b2236', support: '#e2553a',
        car: 'coaster', carColor: '#ff7a33', scenery: 'forest',
        sound: { wind: 500, climb: 'clack' }
      },
      cues: {},
      track: [
        { k: 'start', len: 22 },
        { k: 'climb', len: 50, dh: 20 },
        { k: 'crest', len: 8 },
        { k: 'drop', len: 38, dh: -19 },
        { k: 'right', len: 60, turn: 150 },
        { k: 'bumps', len: 50, amp: 2.2, n: 3 },
        { k: 'left', len: 70, turn: -200 },
        { k: 'climb', len: 30, dh: 8 },
        { k: 'drop', len: 28, dh: -8 },
        { k: 'right', len: 50, turn: 120 },
        { k: 'bumps', len: 32, amp: 1.5, n: 2 },
        { k: 'left', len: 44, turn: -90 },
        { k: 'brake', len: 40 }
      ]
    },
    {
      id: 'mountain',
      name: 'Mountain train',
      blurb: 'A little red train through the snow',
      swatch: ['#3f7fd0', '#a9d4f5', '#eef3fa'],
      y0: 3,
      theme: {
        sky: ['#3f7fd0', '#a9d4f5', '#e6f0fa'], fog: ['#e1ecf8', 70, 360], ground: '#eef3fa',
        hemi: ['#ffffff', '#9fb4d0', 1.0], light: ['#fff4d6', 0.55],
        sun: { kind: 'disc', color: '#fff3b0', at: [240, 190, -480], size: 90 },
        rail: '#4b5568', tie: '#7a5236', support: '#7a5236',
        car: 'train', carColor: '#d8342c', scenery: 'alps', platform: '#b9a58a',
        arch: '#5a5f73',
        sound: { wind: 420, climb: 'chug' }
      },
      cues: {
        start: { kid: 'All aboard!', parent: 'Hold them close, sit nice and low', prep: '' },
        climb: { kid: 'Chugga chugga, up!', parent: '<b>Lift</b> them slowly up' },
        crest: { kid: 'Choo choo!', parent: '<b>Pause</b> at the top' },
        drop: { kid: 'Down the hill!', parent: '<b>Swoop</b> down gently' },
        bumps: { kid: 'Clickety clack!', parent: 'Little <b>bounces</b>, soft and small' },
        brake: { kid: 'Pulling in…', parent: '<b>Big hug</b> at the station' }
      },
      track: [
        { k: 'start', len: 24 },
        { k: 'climb', len: 56, dh: 16 },
        { k: 'crest', len: 8 },
        { k: 'left', len: 56, turn: -120 },
        { k: 'tunnel', len: 46 },
        { k: 'drop', len: 40, dh: -12 },
        { k: 'bumps', len: 40, amp: 1.4, n: 3 },
        { k: 'right', len: 64, turn: 170 },
        { k: 'sway', len: 56, sway: 0.16, n: 2 },
        { k: 'climb', len: 30, dh: 6 },
        { k: 'drop', len: 30, dh: -8 },
        { k: 'left', len: 40, turn: -80 },
        { k: 'brake', len: 40 }
      ]
    },
    {
      id: 'rocket',
      name: 'Rocket to the moon',
      blurb: 'Blast off, float, and land softly',
      swatch: ['#05071a', '#1b2a6b', '#7ff0c4'],
      y0: 3,
      theme: {
        sky: ['#03040f', '#0b1238', '#1b2a6b'], fog: ['#060a1f', 90, 420], ground: '#16233f',
        hemi: ['#c9d6ff', '#1a1f3d', 0.9], light: ['#ffffff', 0.6],
        sun: { kind: 'none' },
        rail: '#7ff0c4', railGlow: true, tie: '#3d4a86', support: null,
        car: 'rocket', carColor: '#e94f4f', scenery: 'space', platform: '#aeb4c6', crowd: 'space',
        climbV: 7.5,
        sound: { wind: 260, climb: 'rumble' }
      },
      cues: {
        start: { kid: 'Three, two, one…', parent: 'Hold them close, sit nice and low', prep: '' },
        climb: { kid: 'Blast off!', parent: '<b>Lift</b> them slowly up, up, up', prep: 'Get ready for lift off' },
        crest: { kid: 'We are in space!', parent: '<b>Hold</b> them up, nice and still' },
        sway: { kid: 'Floating…', parent: '<b>Float</b> them slowly side to side', prep: 'Get ready to float' },
        bumps: { kid: 'Wobbly space rocks!', parent: 'Little <b>wobbles</b>, soft and small', prep: 'Space rocks coming' },
        drop: { kid: 'Zoom to the moon!', parent: '<b>Swoop</b> down gently' },
        brake: { kid: 'Landing…', parent: '<b>Big hug</b>, we made it to the moon' }
      },
      track: [
        { k: 'start', len: 22 },
        { k: 'climb', len: 96, dh: 70 },
        { k: 'crest', len: 12 },
        { k: 'sway', len: 64, sway: 0.15, n: 2 },
        { k: 'left', len: 64, turn: -150 },
        { k: 'bumps', len: 44, amp: 1.6, n: 3 },
        { k: 'right', len: 56, turn: 110 },
        { k: 'drop', len: 44, dh: -16 },
        { k: 'left', len: 48, turn: -90 },
        { k: 'sway', len: 40, sway: 0.12, n: 1 },
        { k: 'brake', len: 44 }
      ]
    },
    {
      id: 'ocean',
      name: 'Ocean slide',
      blurb: 'A big water slide down to the sea',
      swatch: ['#1479c9', '#7fd4f7', '#ffe9a8'],
      y0: 36,
      theme: {
        sky: ['#1479c9', '#7fd4f7', '#d6f3ff'], fog: ['#c4ecff', 80, 380], ground: '#1c8fd0',
        hemi: ['#ffffff', '#3aa0d8', 1.0], light: ['#fff6d8', 0.6],
        sun: { kind: 'disc', color: '#ffe680', at: [-220, 230, -460], size: 100 },
        rail: '#ffffff', tie: '#7fd8f0', tieEvery: 1, tieSize: [1.6, 0.06, 1.08], support: '#f4f8fb',
        car: 'ring', carColor: '#ffd23f', scenery: 'ocean', platform: '#f3e3b8',
        arch: 'rainbow',
        sound: { wind: 900, climb: 'none' }
      },
      cues: {
        start: { kid: 'Top of the slide!', parent: 'Hold them close, sit nice and low', prep: '' },
        drop: { kid: 'Wheee, down we go!', parent: '<b>Swoop</b> down gently' },
        bumps: { kid: 'Splashy waves!', parent: 'Little <b>bounces</b>, soft and small', prep: 'Waves coming' },
        tunnel: { kid: 'Through the tube!', parent: '<b>Cuddle</b> in close and duck down', prep: 'Tube coming, cuddle in' },
        sway: { kid: 'Swish swish!', parent: '<b>Sway</b> slowly side to side' },
        climb: { kid: 'Up the wave!', parent: '<b>Lift</b> them slowly up' },
        brake: { kid: 'Splash!', parent: '<b>Big hug</b> in the pool' }
      },
      track: [
        { k: 'start', len: 20 },
        { k: 'drop', len: 44, dh: -12 },
        { k: 'right', len: 60, turn: 160 },
        { k: 'bumps', len: 40, amp: 1.3, n: 3 },
        { k: 'left', len: 64, turn: -190 },
        { k: 'tunnel', len: 44 },
        { k: 'drop', len: 44, dh: -14 },
        { k: 'sway', len: 56, sway: 0.17, n: 2 },
        { k: 'climb', len: 22, dh: 3 },
        { k: 'drop', len: 34, dh: -10 },
        { k: 'right', len: 44, turn: 100 },
        { k: 'brake', len: 44 }
      ]
    }
  ];

  // The cue for one move of one ride: the ride's own words where it has them.
  function cueFor(ride, k) {
    return Object.assign({}, CUES[k], (ride.cues && ride.cues[k]) || {});
  }

  // Every line a ride can say out loud, for recording voice clips.
  function spokenLines() {
    const out = new Set();
    for (const r of RIDES) for (const s of r.track) {
      const c = cueFor(r, s.k);
      out.add(c.kid);
      if (c.prep) out.add(c.prep);
    }
    return [...out];
  }

  const api = { CUES, RIDES, cueFor, spokenLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RideData = api;
})(typeof self !== 'undefined' ? self : this);
