/* Ride along: turn a ride's list of moves into a path. Plain numbers, no drawing, so it can
   be tested without a browser. */
(function (root) {
  'use strict';
  const ss = (t) => t * t * (3 - 2 * t); // smooth start and end

  function buildTrack(ride) {
    const P = [], SEG = [], TURN = [];
    let x = 0, y = ride.y0 || 3, z = 0, h = 0;
    P.push({ x, y, z }); SEG.push(0); TURN.push(0);
    ride.track.forEach((s, si) => {
      const y0 = y, h0 = h;
      for (let i = 1; i <= s.len; i++) {
        const t = i / s.len, ph = h;
        if (s.turn) h = h0 + s.turn * Math.PI / 180 * ss(t);
        if (s.sway) h = h0 + s.sway * Math.sin(Math.PI * 2 * (s.n || 2) * t) * Math.sin(Math.PI * t);
        if (s.dh) y = y0 + s.dh * ss(t);
        if (s.amp) y = y0 + s.amp * Math.sin(Math.PI * (s.n || 2) * t) ** 2;
        x += Math.sin(h); z -= Math.cos(h);
        P.push({ x, y, z }); SEG.push(si); TURN.push(h - ph);
      }
      y = s.dh ? y0 + s.dh : y0; h = s.turn ? h0 + s.turn * Math.PI / 180 : h0;
    });
    const N = P.length, S = [0], ROLL = [];
    for (let i = 1; i < N; i++) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z));
    // Bank into turns: the average turn rate nearby, capped so it never tips far.
    for (let i = 0; i < N; i++) {
      let a = 0, c = 0;
      for (let j = -6; j <= 6; j++) { const k = i + j; if (k >= 0 && k < N) { a += TURN[k]; c++; } }
      ROLL.push(Math.max(-0.55, Math.min(0.55, a / c * 9)));
    }
    const segStart = ride.track.map((_, si) => S[SEG.indexOf(si)]);
    segStart.push(S[N - 1]);
    return { P, SEG, S, ROLL, N, segStart, total: S[N - 1] };
  }

  const api = { buildTrack };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RideTrack = api;
})(typeof self !== 'undefined' ? self : this);
