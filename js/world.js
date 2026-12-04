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
    /* TVs and TV sticks have small graphics chips: draw at about 720p there and let the TV scale
       it up. A smooth soft picture beats a sharp jerky one. */
    const tvLike = window.parent !== window || /[?&]tv=1/.test(location.search) || /AFT|Android TV|GoogleTV|Google TV|SmartTV|BRAVIA|CrKey|Tizen|Web0S/i.test(navigator.userAgent);
    let ratio = tvLike ? Math.min(window.devicePixelRatio || 1, 1280 / Math.max(640, window.innerWidth)) : Math.min(window.devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(ratio);
    stage.appendChild(renderer.domElement);

    const scene = new T3.Scene();
    const camera = new T3.PerspectiveCamera(72, 1, 0.1, 1400);
    scene.add(camera);
    const UP = new V(0, 1, 0);
    const o = new T3.Object3D();
    const col = new T3.Color();

    let world = null, car = null, skyGroup = null, tk = null, P = [], T = [], ci = 0, lastD = 0, crowds = [];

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
      ci = 0; la = 0; lastD = 0; crowds = [];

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

      /* a station at each end: a platform either side, a roof, and people (kids too) who wave,
         hop and wander about */
      station(4, 20, th, 7, false, rnd);
      station(N - 31, N - 1, th, 30, true, rnd);

      car = makeCar(th.car, th.carColor); camera.add(car);
      return tk;
    }

    /* Put the camera `d` units along the track. */
    const CLOTHES = ['#ff8a3d', '#ffcf5a', '#7ff0c4', '#6fb7ff', '#f472a8', '#b594ff', '#ffffff', '#e94f4f', '#3fbf7f'];
    const SKIN = ['#f6d3b3', '#e8b88f', '#c98f62', '#a06a43', '#7a4a2b', '#ffdfc4'];
    function station(i0, i1, th, people, isEnd, rnd) {
      const mid = Math.floor((i0 + i1) / 2), t = T[mid].clone().setY(0).normalize(), r = new V().crossVectors(t, UP).normalize();
      const y = P[i1].y - 0.32, len = i1 - i0 + (isEnd ? 7 : 0), c = P[i0].clone().lerp(P[i1], 0.5).addScaledVector(t, isEnd ? 3.5 : 0);
      const yaw = Math.atan2(-t.z, t.x) + Math.PI / 2; // boxes are built long along the track
      const box = (w, h, l, color, side, lat, yy, along) => {
        const m = new T3.Mesh(new T3.BoxGeometry(w, h, l), lambert(color));
        m.position.copy(c).addScaledVector(r, side * lat).addScaledVector(t, along || 0); m.position.y = yy; m.rotation.y = yaw; world.add(m); return m;
      };
      const floor = th.platform || '#d9c7a8';
      [-1, 1].forEach((sd) => {
        box(5, y, len, floor, sd, 4.1, y / 2);
        box(0.35, 0.06, len, '#ffcf5a', sd, 1.9, y + 0.03); // the yellow line
        if (isEnd) [-1, 1].forEach((e) => box(0.3, 4.6, 0.3, '#fff1dc', sd, 6.2, y + 2.3, e * 8));
      });
      if (isEnd) {
        box(13.6, 0.3, 19, th.carColor, 0, 0, y + 4.75);
        box(14.2, 0.5, 0.5, '#fff1dc', 0, 0, y + 4.5, 9.5);
        for (let k = 0; k < 11; k++) box(0.5, 0.6, 0.08, CLOTHES[k % CLOTHES.length], 1, (k - 5) * 1.15, y + 3.95, 9.5); // bunting
        /* the car in front, with a grown-up and a little one who have just arrived */
        const front = makeCar(th.car, th.carColor), at = P[i1 - 4];
        front.position.copy(at); front.position.y += 0.15; front.lookAt(front.position.clone().add(t)); world.add(front);
        [[-0.45, 1.0, '#6fb7ff'], [0.4, 0.62, '#ffcf5a']].forEach(([dx, sc, shirt], k) => {
          const b = new T3.Mesh(new T3.CylinderGeometry(0.26 * sc, 0.34 * sc, 0.9 * sc, 8), lambert(shirt));
          b.position.copy(at).addScaledVector(r, dx).addScaledVector(t, 0.2); b.position.y += 0.3 + 0.45 * sc;
          const hd = new T3.Mesh(new T3.SphereGeometry(0.23 * sc, 10, 8), lambert(SKIN[k + 1]));
          hd.position.copy(b.position); hd.position.y += 0.45 * sc + 0.2 * sc; world.add(b, hd);
        });
        box(1.7, 0.9, 0.5, '#e94f4f', 0, 0, y + 0.75, len / 2 - 4.5); // the buffer at the end of the line
        box(1.7, 0.25, 0.52, '#ffffff', 0, 0, y + 0.8, len / 2 - 4.5);
      }
      const body = new T3.CylinderGeometry(0.26, 0.34, 1, 8); body.translate(0, 0.5, 0);
      const arm = new T3.BoxGeometry(0.11, 0.55, 0.11); arm.translate(0, 0.27, 0);
      const crowd = {
        at: c.clone(), t, r, y, lim: len / 2 - 1, list: [], yaw: Math.atan2(-t.z, t.x),
        bodies: new T3.InstancedMesh(body, lambert('#ffffff'), people),
        heads: new T3.InstancedMesh(new T3.SphereGeometry(0.23, 10, 8), lambert('#ffffff'), people),
        arms: new T3.InstancedMesh(arm, lambert('#ffffff'), people)
      };
      for (let k = 0; k < people; k++) {
        const kid = k % 3 === 1, roll = rnd();
        const who = { side: k % 2 ? 1 : -1, along: isEnd ? (rnd() < 0.7 ? rnd() * (len / 2 - 1.5) : -rnd() * (len / 2 - 1.5)) : (rnd() - 0.5) * (len - 3), lat: 2.6 + rnd() * 3, s: kid ? 0.55 + rnd() * 0.15 : 0.92 + rnd() * 0.2, ph: rnd() * 6.3,
          kind: kid ? (roll < 0.6 ? 'hop' : 'wave') : roll < 0.35 ? 'walk' : roll < 0.75 ? 'wave' : 'stand' };
        crowd.list.push(who);
        col.set(th.crowd === 'space' ? (k % 4 ? '#f4f6fb' : '#ff8a3d') : CLOTHES[Math.floor(rnd() * CLOTHES.length)]);
        crowd.bodies.setColorAt(k, col); crowd.arms.setColorAt(k, col);
        col.set(SKIN[Math.floor(rnd() * SKIN.length)]); crowd.heads.setColorAt(k, col);
      }
      world.add(crowd.bodies, crowd.heads, crowd.arms); crowds.push(crowd);
      moveCrowd(crowd, 0);
    }
    /* People on the platforms: some wander, kids hop, lots wave. */
    function moveCrowd(cr, time) {
      cr.list.forEach((w, k) => {
        const along = Math.max(-cr.lim, Math.min(cr.lim, w.along + (w.kind === 'walk' ? Math.sin(time * 0.22 + w.ph) * 5 : 0)));
        const lift = w.kind === 'hop' ? Math.max(0, Math.sin(time * 5 + w.ph)) * 0.22 : w.kind === 'walk' ? Math.abs(Math.sin(time * 3 + w.ph)) * 0.04 : 0;
        const h = 1.15 * w.s;
        o.position.copy(cr.at).addScaledVector(cr.r, w.side * w.lat).addScaledVector(cr.t, along); o.position.y = cr.y + lift;
        o.rotation.set(0, 0, 0); o.scale.set(w.s, h, w.s); o.updateMatrix(); cr.bodies.setMatrixAt(k, o.matrix);
        o.position.y += h + 0.2 * w.s; o.scale.set(w.s, w.s, w.s); o.updateMatrix(); cr.heads.setMatrixAt(k, o.matrix);
        const waving = w.kind === 'wave' || w.kind === 'hop';
        o.position.y = cr.y + lift + h * 0.82; o.position.addScaledVector(cr.t, 0.33 * w.s);
        o.rotation.set(0, cr.yaw, 0); o.rotateZ(waving ? -0.5 + Math.sin(time * 6 + w.ph) * 0.45 : Math.PI - 0.12);
        o.updateMatrix(); cr.arms.setMatrixAt(k, o.matrix);
      });
      cr.bodies.instanceMatrix.needsUpdate = cr.heads.instanceMatrix.needsUpdate = cr.arms.instanceMatrix.needsUpdate = true;
    }
    /* Only the station you can see is kept moving. */
    function update(time) { for (const cr of crowds) if (cr.at.distanceToSquared(camera.position) < 150 * 150) moveCrowd(cr, time); }

    /* Where the track is `dist` units along, as a smooth curve through the points (not straight
       hops between them). Past the end it carries straight on, so the view never dips. */
    const pA = new V(), tA = new V(), rA = new V(), uA = new V(), pB = new V(), tB = new V(), rB = new V(), uB = new V();
    let la = 0;
    function idxAt(dist, i) { const S = tk.S, N = tk.N; if (S[i] > dist) i = 0; while (i < N - 2 && S[i + 1] < dist) i++; return i; }
    function sample(dist, i, outP, outT) {
      const N = tk.N, S = tk.S;
      if (dist >= tk.total) { outT.copy(T[N - 1]); outP.copy(P[N - 1]).addScaledVector(outT, dist - tk.total); return tk.ROLL[N - 1]; }
      const f = Math.min(1, Math.max(0, (dist - S[i]) / (S[i + 1] - S[i] || 1))), f2 = f * f, f3 = f2 * f;
      const p0 = P[Math.max(i - 1, 0)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(i + 2, N - 1)];
      const cr = (a, b, c, e) => 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f2 + (3 * b - a - 3 * c + e) * f3);
      outP.set(cr(p0.x, p1.x, p2.x, p3.x), cr(p0.y, p1.y, p2.y, p3.y), cr(p0.z, p1.z, p2.z, p3.z));
      outT.copy(T[i]).lerp(T[i + 1], f).normalize();
      return tk.ROLL[i] * (1 - f) + tk.ROLL[i + 1] * f;
    }
    /* Put the camera `d` units along the track. Nothing here makes new objects: on a TV stick,
       clearing those away is what makes a picture stutter. */
    function place(d, calm) {
      if (!tk) return;
      if (d < lastD) ci = la = 0;
      lastD = d;
      ci = idxAt(d, ci);
      const roll = sample(d, ci, pA, tA) * (calm ? 0.4 : 1);
      rA.crossVectors(tA, UP).normalize(); uA.crossVectors(rA, tA).normalize();
      camera.position.copy(pA).addScaledVector(uA, 1.45);
      la = idxAt(d + 7, Math.max(la, ci));
      sample(d + 7, la, pB, tB);
      rB.crossVectors(tB, UP).normalize(); uB.crossVectors(rB, tB).normalize();
      camera.up.copy(uA).multiplyScalar(Math.cos(roll)).addScaledVector(rA, Math.sin(roll));
      camera.lookAt(pB.addScaledVector(uB, 1.1));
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

    return { load, place, update, resize, easeOff, cam: () => camera, render: () => renderer.render(scene, camera), index: () => ci, y: () => (P[ci] ? P[ci].y : 0) };
  }

  window.RideWorld = { create };
})();
