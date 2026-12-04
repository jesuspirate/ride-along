/* Ride along: draws a ride. Everything on screen is made here from simple shapes, so there
   are no videos, photos or downloads to license or wait for. */
(function () {
  'use strict';

  function create(stage) {
    const T3 = window.THREE;
    let renderer;
    try { renderer = new T3.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); }
    catch (e) { return null; }
    const V = T3.Vector3;
    let ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(ratio);
    stage.appendChild(renderer.domElement);

    const scene = new T3.Scene();
    const camera = new T3.PerspectiveCamera(72, 1, 0.1, 1400);
    scene.add(camera);
    const UP = new V(0, 1, 0);
    const o = new T3.Object3D();
    const col = new T3.Color();

    let world = null, car = null, skyGroup = null, tk = null, P = [], T = [], ci = 0, lastD = 0;

    const frame = (i) => {
      const r = new V().crossVectors(T[i], UP).normalize();
      const u = new V().crossVectors(r, T[i]).normalize();
      return { r, u };
    };
    const lambert = (c, extra) => new T3.MeshLambertMaterial(Object.assign({ color: c }, extra || {}));

    function dispose(obj) {
      obj.traverse((m) => {
        if (m.geometry) m.geometry.dispose();
        const mats = m.material ? (Array.isArray(m.material) ? m.material : [m.material]) : [];
        mats.forEach((mt) => { if (mt.map) mt.map.dispose(); mt.dispose(); });
      });
    }

    function sunSprite(sun) {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      if (sun.kind === 'striped') {
        const grd = g.createLinearGradient(0, 0, 0, 256); grd.addColorStop(0, '#ffe27a'); grd.addColorStop(1, '#ff5a3c');
        g.fillStyle = grd; g.beginPath(); g.arc(128, 128, 125, 0, 7); g.fill();
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 6; i++) g.fillRect(0, 150 + i * 17, 256, 3 + i * 1.5);
      } else {
        const grd = g.createRadialGradient(128, 128, 60, 128, 128, 126);
        grd.addColorStop(0, sun.color); grd.addColorStop(0.62, sun.color); grd.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
      }
      const sp = new T3.Sprite(new T3.SpriteMaterial({ map: new T3.CanvasTexture(c), fog: false, depthWrite: false }));
      sp.scale.set(sun.size, sun.size, 1); sp.position.set(sun.at[0], sun.at[1], sun.at[2]);
      return sp;
    }

    function makeCar(kind, color) {
      const g = new T3.Group();
      const cream = lambert('#fff1dc');
      if (kind === 'ring') {
        const ring = new T3.Mesh(new T3.TorusGeometry(1.05, 0.3, 10, 28), lambert(color));
        ring.rotation.x = Math.PI / 2; ring.position.set(0, -0.15, 0.25);
        const stripe = new T3.Mesh(new T3.TorusGeometry(1.05, 0.31, 6, 28, 0.5), lambert('#ffffff'));
        stripe.rotation.x = Math.PI / 2; stripe.rotation.z = Math.PI / 2 - 0.25; stripe.position.copy(ring.position);
        g.add(ring, stripe);
      } else {
        const body = new T3.Mesh(new T3.BoxGeometry(1.9, 0.35, 1), lambert(kind === 'rocket' ? '#26306b' : color));
        g.add(body);
        if (kind === 'coaster') {
          const bar = new T3.Mesh(new T3.CylinderGeometry(0.045, 0.045, 1.6, 8), cream);
          bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.3, 0.2); g.add(bar);
        } else if (kind === 'train') {
          const stack = new T3.Mesh(new T3.CylinderGeometry(0.17, 0.12, 0.5, 10), lambert('#22232b'));
          stack.position.set(0, 0.4, -0.2);
          const trim = new T3.Mesh(new T3.BoxGeometry(1.94, 0.08, 0.14), lambert('#ffd23f'));
          trim.position.set(0, 0.16, -0.44);
          g.add(stack, trim);
        } else if (kind === 'rocket') {
          const nose = new T3.Mesh(new T3.ConeGeometry(0.42, 1.1, 14), lambert(color));
          nose.rotation.x = -Math.PI / 2; nose.position.set(0, 0.12, -0.95);
          const glass = new T3.Mesh(new T3.BoxGeometry(1.5, 0.05, 0.5), new T3.MeshBasicMaterial({ color: '#7ff0c4' }));
          glass.position.set(0, 0.2, 0.1);
          g.add(nose, glass);
        }
      }
      g.position.set(0, -1.3, -1.7);
      return g;
    }

    function load(ride) {
      if (world) { scene.remove(world); dispose(world); }
      if (car) { camera.remove(car); dispose(car); }
      const th = ride.theme;
      tk = window.RideTrack.buildTrack(ride);
      const N = tk.N;
      P = tk.P.map((p) => new V(p.x, p.y, p.z));
      T = [];
      for (let i = 0; i < N; i++) T.push(P[Math.min(i + 1, N - 1)].clone().sub(P[Math.max(i - 1, 0)]).normalize());
      const ROLL = tk.ROLL;
      ci = 0; lastD = 0;

      world = new T3.Group(); scene.add(world);
      scene.fog = new T3.Fog(th.fog[0], th.fog[1], th.fog[2]);
      renderer.setClearColor(th.fog[0]);

      /* sky, sun and stars travel with the camera so they never get closer */
      skyGroup = new T3.Group(); world.add(skyGroup);
      skyGroup.add(new T3.Mesh(new T3.SphereGeometry(1000, 24, 12), new T3.ShaderMaterial({
        side: T3.BackSide, depthWrite: false, fog: false,
        uniforms: { top: { value: new T3.Color(th.sky[0]) }, mid: { value: new T3.Color(th.sky[1]) }, hor: { value: new T3.Color(th.sky[2]) } },
        vertexShader: 'varying vec3 w;void main(){w=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform vec3 top,mid,hor;varying vec3 w;void main(){float y=max(w.y,0.);vec3 c=mix(hor,mid,smoothstep(0.,.25,y));c=mix(c,top,smoothstep(.2,.7,y));gl_FragColor=vec4(c,1.);}'
      })));
      if (th.sun.kind !== 'none') skyGroup.add(sunSprite(th.sun));

      world.add(new T3.HemisphereLight(th.hemi[0], th.hemi[1], th.hemi[2]));
      const dl = new T3.DirectionalLight(th.light[0], th.light[1]); dl.position.set(-40, 60, -80); world.add(dl);

      const cx = P.reduce((a, p) => a + p.x, 0) / N, cz = P.reduce((a, p) => a + p.z, 0) / N;
      const ground = new T3.Mesh(new T3.CircleGeometry(1300, 40), lambert(th.ground));
      ground.rotation.x = -Math.PI / 2; ground.position.set(cx, 0, cz); world.add(ground);

      /* rails */
      const railMat = th.railGlow ? new T3.MeshBasicMaterial({ color: th.rail }) : lambert(th.rail);
      [-1, 1].forEach((sd) => {
        const pts = P.map((p, i) => { const f = frame(i), a = ROLL[i]; return p.clone().addScaledVector(f.r, sd * 0.7 * Math.cos(a)).addScaledVector(f.u, -sd * 0.7 * Math.sin(a)); });
        world.add(new T3.Mesh(new T3.TubeGeometry(new T3.CatmullRomCurve3(pts), N * 2, 0.09, 6, false), railMat));
      });
      /* ties (or, on the slide, the bed of the chute) */
      const every = th.tieEvery || 2, ts = th.tieSize || [1.9, 0.12, 0.32];
      const ties = new T3.InstancedMesh(new T3.BoxGeometry(ts[0], ts[1], ts[2]), lambert(th.tie), Math.ceil(N / every));
      let n = 0;
      for (let i = 0; i < N; i += every) { o.scale.set(1, 1, 1); o.position.copy(P[i]); o.position.y -= 0.08; o.lookAt(P[i].clone().add(T[i])); o.rotateZ(ROLL[i]); o.updateMatrix(); ties.setMatrixAt(n++, o.matrix); }
      ties.count = n; world.add(ties);
      /* supports */
      if (th.support) {
        const sup = new T3.InstancedMesh(new T3.CylinderGeometry(0.16, 0.22, 1, 6), lambert(th.support), Math.ceil(N / 7));
        n = 0;
        for (let i = 0; i < N; i += 7) { const hh = P[i].y - 0.2; if (hh < 0.4) continue; o.position.set(P[i].x, hh / 2, P[i].z); o.rotation.set(0, 0, 0); o.scale.set(1, hh, 1); o.updateMatrix(); sup.setMatrixAt(n++, o.matrix); }
        sup.count = n; world.add(sup);
      }
      /* tunnel arches */
      const archAt = [];
      for (let i = 0; i < N; i += 3) if (ride.track[tk.SEG[i]].k === 'tunnel') archAt.push(i);
      if (archAt.length) {
        const arches = new T3.InstancedMesh(new T3.TorusGeometry(3, 0.34, 6, 18), lambert('#ffffff'), archAt.length);
        archAt.forEach((i, a) => {
          o.scale.set(1, 1, 1); o.position.copy(P[i]).addScaledVector(frame(i).u, 1.1); o.lookAt(o.position.clone().add(T[i])); o.updateMatrix();
          arches.setMatrixAt(a, o.matrix);
          if (th.arch === 'rainbow') col.setHSL((a / 7) % 1, 0.85, 0.6); else col.set(th.arch || '#5a5f73');
          arches.setColorAt(a, col);
        });
        world.add(arches);
      }

      /* scenery */
      let seed = 7 + ride.id.length * 131;
      const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      const clearOf = (tx, tz, gap) => { for (let i = 0; i < N; i += 3) { const dx = P[i].x - tx, dz = P[i].z - tz; if (dx * dx + dz * dz < gap) return false; } return true; };
      const scatter = (count, spread, gap, each) => { let c = 0; for (let k = 0; k < count * 4 && c < count; k++) { const tx = cx + (rnd() - 0.5) * spread, tz = cz + (rnd() - 0.5) * spread; if (!clearOf(tx, tz, gap)) continue; each(tx, tz, c++); } return c; };
      const put = (mesh, i, x, y, z, sx, sy, sz, ry) => { o.position.set(x, y, z); o.rotation.set(0, ry || 0, 0); o.scale.set(sx, sy, sz); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); };
      const ringOf = (count, r0, r1, each) => { for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2 + rnd() * 0.3, r = r0 + rnd() * (r1 - r0); each(cx + Math.cos(a) * r, cz + Math.sin(a) * r, k); } };
      const clouds = (count) => {
        const m = new T3.InstancedMesh(new T3.IcosahedronGeometry(1, 1), lambert('#ffffff'), count);
        for (let k = 0; k < count; k++) put(m, k, cx + (rnd() - 0.5) * 800, 130 + rnd() * 80, cz + (rnd() - 0.5) * 800, 26 + rnd() * 26, 7 + rnd() * 5, 16 + rnd() * 12, rnd() * 3);
        world.add(m);
      };

      if (th.scenery === 'forest') {
        const trees = new T3.InstancedMesh(new T3.ConeGeometry(1, 1, 7), lambert('#2f4a3e'), 420);
        trees.count = scatter(420, 520, 90, (x, z, i) => { const s = 2 + rnd() * 4; put(trees, i, x, s * 1.2, z, s, s * 2.4, s); });
        world.add(trees);
        const hillMat = lambert('#5b3560');
        ringOf(14, 380, 460, (x, z) => { const hh = 40 + rnd() * 70; const m = new T3.Mesh(new T3.ConeGeometry(70 + rnd() * 60, hh, 6), hillMat); m.position.set(x, hh / 2 - 4, z); world.add(m); });
      } else if (th.scenery === 'alps') {
        const pines = new T3.InstancedMesh(new T3.ConeGeometry(1, 1, 7), lambert('#2e5a46'), 320);
        const caps = new T3.InstancedMesh(new T3.ConeGeometry(1, 1, 7), lambert('#ffffff'), 320);
        const c = scatter(320, 540, 100, (x, z, i) => { const s = 2 + rnd() * 3.5, h = s * 2.6; put(pines, i, x, h / 2, z, s, h, s); put(caps, i, x, h * 0.8, z, s * 0.42, h * 0.42, s * 0.42); });
        pines.count = caps.count = c; world.add(pines, caps);
        const rock = lambert('#8a93a8'), snow = lambert('#ffffff');
        ringOf(13, 400, 500, (x, z) => {
          const hh = 130 + rnd() * 120, r = 100 + rnd() * 70;
          const m = new T3.Mesh(new T3.ConeGeometry(r, hh, 7), rock); m.position.set(x, hh / 2 - 6, z); m.rotation.y = rnd() * 3;
          const cap = new T3.Mesh(new T3.ConeGeometry(r * 0.36, hh * 0.36, 7), snow); cap.position.set(x, hh * 0.82 - 5, z); cap.rotation.y = m.rotation.y;
          world.add(m, cap);
        });
        clouds(10);
      } else if (th.scenery === 'ocean') {
        const sand = new T3.InstancedMesh(new T3.ConeGeometry(1, 1, 12), lambert('#f3dba0'), 16);
        const trunk = new T3.InstancedMesh(new T3.CylinderGeometry(0.5, 0.7, 1, 6), lambert('#8a5a3a'), 40);
        const leaf = new T3.InstancedMesh(new T3.IcosahedronGeometry(1, 0), lambert('#2fae6b'), 40);
        let tn = 0;
        sand.count = scatter(16, 620, 900, (x, z, i) => {
          const r = 14 + rnd() * 16; put(sand, i, x, 1.2, z, r, 3.4, r);
          const palms = 1 + Math.floor(rnd() * 3);
          for (let p = 0; p < palms && tn < 40; p++) { const px = x + (rnd() - 0.5) * r * 0.7, pz = z + (rnd() - 0.5) * r * 0.7, h = 8 + rnd() * 6; put(trunk, tn, px, 2 + h / 2, pz, 1, h, 1); put(leaf, tn, px, 2.6 + h, pz, 4.4, 1.5, 4.4, rnd() * 3); tn++; }
        });
        trunk.count = leaf.count = tn; world.add(sand, trunk, leaf);
        clouds(12);
      } else if (th.scenery === 'space') {
        const sg = new T3.BufferGeometry(), pos = new Float32Array(900 * 3);
        for (let k = 0; k < 900; k++) { const a = rnd() * Math.PI * 2, y = rnd() * 1.7 - 0.7, r = Math.sqrt(1 - Math.min(1, y * y)); pos[k * 3] = Math.cos(a) * r * 900; pos[k * 3 + 1] = y * 900; pos[k * 3 + 2] = Math.sin(a) * r * 900; }
        sg.setAttribute('position', new T3.BufferAttribute(pos, 3));
        skyGroup.add(new T3.Points(sg, new T3.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, fog: false, depthWrite: false })));
        /* the moon sits under the end of the track, so the ride lands on it */
        const end = P[N - 1], R = 80;
        const moon = new T3.Mesh(new T3.SphereGeometry(R, 40, 24), lambert('#d5d8e0', { fog: false }));
        moon.position.set(end.x, end.y - R - 0.5, end.z); world.add(moon);
        const crater = lambert('#a9aebb', { fog: false });
        for (let k = 0; k < 16; k++) {
          const a = rnd() * Math.PI * 2, tilt = 0.12 + rnd() * 0.75, cr = 4 + rnd() * 8;
          const dir = new V(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
          const m = new T3.Mesh(new T3.CircleGeometry(cr, 16), crater);
          m.position.copy(moon.position).addScaledVector(dir, R + 0.25); m.lookAt(m.position.clone().add(dir)); world.add(m);
        }
        /* planets beside the floating part, rocks beside the bumpy part */
        const hues = ['#ff9f6b', '#7fb8ff', '#ffd23f', '#c79bff', '#7ff0c4'];
        ride.track.forEach((s, si) => {
          const i0 = tk.SEG.indexOf(si), i1 = tk.SEG.lastIndexOf(si);
          if (s.k === 'sway' || s.k === 'crest' || s.k === 'left') {
            const i = Math.floor((i0 + i1) / 2), f = frame(i), side = si % 2 ? 1 : -1, r = 9 + rnd() * 9;
            const pl = new T3.Mesh(new T3.SphereGeometry(r, 20, 14), lambert(hues[si % hues.length], { fog: false }));
            pl.position.copy(P[i]).addScaledVector(f.r, side * (48 + rnd() * 30)).addScaledVector(UP, 8 + rnd() * 22); world.add(pl);
            if (si % 2) { const rg = new T3.Mesh(new T3.TorusGeometry(r * 1.7, r * 0.12, 4, 32), lambert('#fff1dc', { fog: false })); rg.position.copy(pl.position); rg.rotation.x = 1.2; rg.scale.z = 0.2; world.add(rg); }
          }
          if (s.k === 'bumps') {
            const rocks = new T3.InstancedMesh(new T3.IcosahedronGeometry(1, 0), lambert('#8d8fa3'), 26);
            for (let k = 0; k < 26; k++) { const i = i0 + Math.floor(rnd() * (i1 - i0)), f = frame(i), side = rnd() < 0.5 ? -1 : 1, sc = 0.6 + rnd() * 2; const p = P[i].clone().addScaledVector(f.r, side * (5 + rnd() * 16)).addScaledVector(UP, rnd() * 12 - 3); put(rocks, k, p.x, p.y, p.z, sc, sc * (0.7 + rnd() * 0.5), sc, rnd() * 3); }
            world.add(rocks);
          }
        });
        /* a few lights on the ground, so the launch pad feels like home getting smaller */
        const lights = new T3.InstancedMesh(new T3.BoxGeometry(1, 1, 1), new T3.MeshBasicMaterial({ color: '#ffcf5a' }), 120);
        lights.count = scatter(120, 420, 60, (x, z, i) => { const s = 0.8 + rnd() * 1.6; put(lights, i, x, s / 2, z, s, s * (1 + rnd() * 3), s); });
        world.add(lights);
      }

      car = makeCar(th.car, th.carColor); camera.add(car);
      return tk;
    }

    /* Put the camera `d` units along the track. */
    function place(d, calm) {
      if (!tk) return;
      const N = tk.N, S = tk.S;
      if (d < lastD) ci = 0;
      lastD = d;
      while (ci < N - 2 && S[ci + 1] < d) ci++;
      const f = Math.min(1, Math.max(0, (d - S[ci]) / (S[ci + 1] - S[ci] || 1)));
      const p = P[ci].clone().lerp(P[ci + 1], f), roll = (tk.ROLL[ci] * (1 - f) + tk.ROLL[ci + 1] * f) * (calm ? 0.4 : 1);
      const fr = frame(ci);
      camera.position.copy(p).addScaledVector(fr.u, 1.45);
      let la = ci; while (la < N - 1 && S[la] < d + 7) la++;
      camera.up.copy(fr.u).multiplyScalar(Math.cos(roll)).addScaledVector(fr.r, Math.sin(roll));
      camera.lookAt(P[la].clone().addScaledVector(frame(la).u, 1.1));
      skyGroup.position.copy(camera.position);
      return ci;
    }

    function resize() {
      const w = window.innerWidth, h = window.innerHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.fov = w < h ? 90 : 72; camera.updateProjectionMatrix();
    }
    /* Slow screens (TV sticks) get a softer picture instead of a jerky ride. */
    function easeOff() {
      if (ratio <= 0.6) return false;
      ratio = ratio > 1 ? 1 : ratio - 0.2; renderer.setPixelRatio(ratio); resize(); return true;
    }
    window.addEventListener('resize', resize); resize();

    return { load, place, resize, easeOff, render: () => renderer.render(scene, camera), index: () => ci, y: () => (P[ci] ? P[ci].y : 0) };
  }

  window.RideWorld = { create };
})();
