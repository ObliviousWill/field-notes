/* Draws a Match with three.js: numbered discs in club colours, stands and floodlight shadows, seen by an
   orthographic camera directly above. If WebGL is missing it falls back to a flat 2D canvas. */
(function () {
const { L, W } = window.Engine;
const lerp = (a, b, t) => a + (b - a) * t;
const lum = c => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11) / 255; };

function token(k, n, gk) { // one player: a bold numbered disc, outlined like the club badges
  const c = document.createElement('canvas'), Z = 160; c.width = c.height = Z; const x = c.getContext('2d'), o = Z / 2, base = gk ? k.gk : k.c1, C = (r, f) => { x.fillStyle = f; x.beginPath(); x.arc(o, o, r, 0, 7); x.fill(); };
  C(79, '#14141a'); C(69, gk ? '#ffffff' : k.c2); C(59, base); x.save(); x.beginPath(); x.arc(o, o, 59, 0, 7); x.clip(); x.fillStyle = k.c2; if (!gk) { if (k.pat === 'stripes') [30, 72, 114].forEach(v => x.fillRect(v, 0, 16, Z)); if (k.pat === 'hoops') [34, 104].forEach(v => x.fillRect(0, v, Z, 22)); } x.restore();
  const busy = !gk && (k.pat === 'stripes' || k.pat === 'hoops'), f = busy ? '#ffffff' : lum(base) > .6 ? '#14141a' : '#ffffff'; x.font = '800 ' + (String(n).length > 1 ? 84 : 98) + 'px "Barlow Condensed", "Arial Narrow", Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; if (busy) { x.lineWidth = 20; x.strokeStyle = '#14141a'; x.strokeText(n, o, o + 5); } x.fillStyle = f; x.fillText(n, o, o + 5); return c;
}
function pitchCanvas(px) {
  const c = document.createElement('canvas'), mx = 8, my = 7, k = px; c.width = (L * 2 + mx * 2) * k; c.height = (W * 2 + my * 2) * k; const x = c.getContext('2d');
  x.fillStyle = '#2f7a3d'; x.fillRect(0, 0, c.width, c.height); x.save(); x.scale(k, k); x.translate(mx, my);
  for (let i = 0; i < 14; i++) { x.fillStyle = i % 2 ? '#43994f' : '#378745'; x.fillRect(i * 7.5, -2, 7.55, 72); }
  x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = .36; const R = (a, b, w, h) => x.strokeRect(a, b, w, h), C = (a, b, r, s, e) => { x.beginPath(); x.arc(a, b, r, s, e); x.stroke(); };
  R(0, 0, 105, 68); R(52.5, 0, 0, 68); C(52.5, 34, 9.15, 0, 7); for (const m of [0, 1]) { const f = v => m ? 105 - v : v; R(Math.min(f(0), f(16.5)), 13.85, 16.5, 40.3); R(Math.min(f(0), f(5.5)), 24.85, 5.5, 18.3); const a = Math.acos(5.5 / 9.15); C(f(11), 34, 9.15, m ? Math.PI - a : -a, m ? Math.PI + a : a); }
  C(0, 0, 1, 0, 1.571); C(105, 0, 1, 1.571, 3.142); C(105, 68, 1, 3.142, 4.713); C(0, 68, 1, 4.713, 6.284); x.fillStyle = '#fff'; [[11, 34], [94, 34], [52.5, 34]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, .5, 0, 7); x.fill(); });
  x.restore(); return c;
}

class Scene3D {
  constructor(canvas, o) {
    const T = THREE; this.o = o; this.canvas = canvas;
    this.R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.R.outputEncoding = T.sRGBEncoding; this.R.shadowMap.enabled = true; this.R.shadowMap.type = T.PCFSoftShadowMap;
    const s = this.s = new T.Scene(); s.background = new T.Color(o.night ? '#10161d' : '#4a5560');
    s.add(new T.HemisphereLight(o.night ? '#cfe0ff' : '#ffffff', '#35583a', o.night ? .62 : .72));
    const sun = new T.DirectionalLight(o.night ? '#eaf2ff' : '#fff1d6', .72); sun.position.set(-26, 62, 34); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -72, right: 72, top: 60, bottom: -60, near: 5, far: 170 }); sun.shadow.bias = -.0008; s.add(sun);
    this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 1, 200); this.cam.position.set(0, 100, 0);
    const tex = cv => { const t = new T.CanvasTexture(cv); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t; }; this.tex = tex;
    const M = (c, m) => new T.MeshLambertMaterial({ color: c, map: m || null }), flat = (w, h, mat, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), mat); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.receiveShadow = true; s.add(m); return m; };
    flat(L * 2 + 16, W * 2 + 14, M('#ffffff', tex(pitchCanvas(Math.min(devicePixelRatio, 2) > 1 ? 14 : 10))), 0, 0, 0);
    flat(400, 400, M('#59616a'), 0, -.2, 0);
    // stands: stepped terraces with a crowd in the home colours
    const st = M(o.night ? '#2f3540' : '#59616c'); const spots = [];
    for (let r = 0; r < 14; r++) { const y = .8 + r * .75, zx = L + 9.5 + r * 1.7, zy = W + 8.5 + r * 1.7;
      for (const q of [-1, 1]) { const a = new T.Mesh(new T.BoxGeometry(1.7, y, W * 2 + 14), st); a.position.set(q * zx, y / 2, 0); const b = new T.Mesh(new T.BoxGeometry(L * 2 + 16, y, 1.7), st); b.position.set(0, y / 2, q * zy); s.add(a, b);
        for (let i = -W - 5; i < W + 5; i += 1.35) spots.push([q * zx, y, i]); for (let i = -L - 6; i < L + 6; i += 1.35) spots.push([i, y, q * zy]); } }
    const fill = o.fill == null ? .9 : o.fill, seats = spots.filter(() => Math.random() < fill), cg = new T.SphereGeometry(.5, 7, 5), cr = this.crowd = new T.InstancedMesh(cg, M('#ffffff'), seats.length), cs = [o.crowd[0], o.crowd[0], o.crowd[1], '#e9e4da', '#2c3038', '#6b4a3a', '#c9a58a'].map(c => new T.Color(c).convertSRGBToLinear()), m4 = this.m4 = new T.Matrix4(); this.seats = seats.map(p => [...p, Math.random() * 6]);
    seats.forEach((p, i) => { m4.makeTranslation(p[0], p[1] + .5, p[2]); cr.setMatrixAt(i, m4); cr.setColorAt(i, cs[Math.random() * cs.length | 0]); }); s.add(cr);
    // touchline boards
    const words = o.boards; const board = (len, flip) => { const c = document.createElement('canvas'); c.width = 2048; c.height = 48; const x = c.getContext('2d'), n = Math.max(2, Math.round(len / 27)); for (let i = 0; i < n; i++) { x.fillStyle = i % 2 ? o.crowd[1] : o.crowd[0]; x.fillRect(i * 2048 / n, 0, 2048 / n, 48); x.fillStyle = lum(i % 2 ? o.crowd[1] : o.crowd[0]) > .55 ? '#16161d' : '#fff'; x.font = '800 38px "Barlow Condensed", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(words[i % words.length], (i + .5) * 2048 / n, 26, 2048 / n - 30); } return tex(c); };
    for (const q of [-1, 1]) { const a = flat(L * 2 + 6, 2, M('#fff', board(110)), 0, .5, q * (W + 5.6)); if (q < 0) a.rotation.z = Math.PI; const b = flat(W * 2 + 4, 2, M('#fff', board(70)), q * (L + 6.6), .5, 0); b.rotation.z = q * -Math.PI / 2; }
    // goals
    const pm = M('#ffffff'), post = (h, x, y, z, rx, rz) => { const m = new T.Mesh(new T.CylinderGeometry(.13, .13, h, 8), pm); m.position.set(x, y, z); if (rx) m.rotation.x = Math.PI / 2; m.castShadow = true; s.add(m); };
    for (const q of [-1, 1]) { const x = q * L; post(2.44, x, 1.22, 3.72); post(2.44, x, 1.22, -3.72); post(7.5, x, 2.44, 0, 1); const v = []; for (let i = 0; i <= 14; i++) { const z = -3.66 + i * 7.32 / 14; v.push(x, 2.44, z, x + q * 2, 2, z); } for (let i = 1; i <= 5; i++) v.push(x + q * i * .4, 2.4 - i * .08, -3.66, x + q * i * .4, 2.4 - i * .08, 3.66); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); s.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .55 }))); }
    // players: a disc each, with a hidden drum underneath to throw the shadow
    this.nt = {}; this.R0 = 2.15; this.pl = []; const drum = new T.CylinderGeometry(this.R0 * .93, this.R0 * .93, 1.1, 28), dm = M('#14141a'), dg = new T.CircleGeometry(this.R0, 40);
    for (let i = 0; i < 22; i++) { const a = new T.Mesh(drum, dm); a.castShadow = true; const b = new T.Mesh(dg, new T.MeshBasicMaterial({ transparent: true })); b.renderOrder = 2; s.add(a, b); this.pl.push([a, b]); }
    this.halo = new T.Mesh(new T.RingGeometry(this.R0 * 1.06, this.R0 * 1.3, 40), new T.MeshBasicMaterial({ color: '#ffffff' })); this.halo.rotation.x = -Math.PI / 2; s.add(this.halo);
    this.ballM = new T.Mesh(new T.SphereGeometry(1, 18, 14), new T.MeshBasicMaterial({ color: '#ffe83d' })); this.ballM.castShadow = true; this.ballO = new T.Mesh(new T.CircleGeometry(1.42, 28), new T.MeshBasicMaterial({ color: '#14141a' })); this.ballO.rotation.x = -Math.PI / 2; s.add(this.ballM, this.ballO); this.time = 0;
    this.dots = new T.InstancedMesh(new T.CircleGeometry(.62, 14), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: .8 }), 160); this.dots.count = 0; this.dots.frustumCulled = false; s.add(this.dots); this.dq = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2); this.ds = new T.Vector3(); this.dp = new T.Vector3(); this.idle = 0;
  }
  tex1(p, k, gk) { const id = p.team + '-' + p.no + (gk ? 'g' : ''); return this.nt[id] || (this.nt[id] = this.tex(token(k, p.no, gk))); }
  resize(w, h) {
    this.R.setPixelRatio(Math.min(devicePixelRatio, 2)); this.R.setSize(w, h, false); const tall = this.tall = h > w, f = this.o.flip ? -1 : 1, need = tall ? [W + 4.6, L + 5] : [L + 5, W + 4.6], a = w / h; let hw = need[0], hh = need[1]; if (hw / hh < a) hw = hh * a; else hh = hw / a;
    Object.assign(this.cam, { left: -hw, right: hw, top: hh, bottom: -hh }); this.cam.up.set(tall ? f : 0, 0, tall ? 0 : -f); this.cam.lookAt(0, 0, 0); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld(); this.hw = hw; this.hh = hh; this.cw = w; this.ch = h;
  }
  /* fx: a = how visible the players are, focus = ids in the spotlight, dots = the ball's path so far */
  render(m, prev, al, dt, fx = { a: 1 }) {
    if (fx.a <= .01) { if (this.idle > 2 && !(m.phase === 'goal')) return; this.idle++; } else this.idle = 0;
    { const d = fx.dots || [], n = Math.min(160, d.length); for (let i = 0; i < n; i++) { const q = d[d.length - n + i], k = .55 + .45 * i / n; this.m4.compose(this.dp.set(q[0], .15, q[1]), this.dq, this.ds.set(k, k, k)); this.dots.setMatrixAt(i, this.m4); } this.dots.count = fx.a > .3 ? n : 0; this.dots.instanceMatrix.needsUpdate = true; }
    this.time += dt; const P = m.P, o = this.o, b = m.ball;
    const at = P.map((p, i) => { const pp = prev && prev.P[i] && prev.P[i].id === p.id ? prev.P[i] : p; return [lerp(pp.x, p.x, al), lerp(pp.y, p.y, al)]; });
    for (let i = 0; i < 22; i++) for (let j = i + 1; j < 22; j++) { if (P[i].off || P[j].off) continue; const dx = at[j][0] - at[i][0], dz = at[j][1] - at[i][1], q = Math.hypot(dx, dz); if (q < 3.4 && q > .01) { const k = (3.4 - q) * .42 / q; at[i][0] -= dx * k; at[i][1] -= dz * k; at[j][0] += dx * k; at[j][1] += dz * k; } } // discs nudge apart so numbers stay readable
    for (let i = 0; i < 22; i++) {
      const p = P[i], [d, c] = this.pl[i], lit = !fx.focus || fx.focus.has(p.id), op = fx.a * (lit ? 1 : .3); c.visible = !p.off && op > .02; d.visible = c.visible && op > .6; if (!c.visible) continue; c.material.opacity = op; c.renderOrder = lit ? 3 : 2; const sc = lit ? 1.08 : .86; c.scale.setScalar(sc);
      const [x, z] = at[i], own = b.own === p, h = own ? 1.4 : .5 + i * .02; d.position.set(x, h - .55 + .5, z); c.position.set(x, h + .62, z); c.quaternion.copy(this.cam.quaternion); const t = this.tex1(p, o.kits[p.team], !p.k); if (c.material.map !== t) { c.material.map = t; c.material.needsUpdate = true; }
      if (own) { this.halo.position.set(x, h + .5, z); }
    }
    const seen = fx.a > .3; this.halo.visible = !!b.own && seen; this.ballM.visible = this.ballO.visible = seen; const own = b.own, pb = prev && Math.hypot(prev.b.x - b.x, prev.b.y - b.y) < 12 ? prev.b : b; let bx = lerp(pb.x, b.x, al), bz = lerp(pb.y, b.y, al); const by = Math.max(0, lerp(pb.z, b.z, al)); if (own) { const i = P.indexOf(own); if (i >= 0) { bx = at[i][0] + Math.cos(own.dir) * 2.5; bz = at[i][1] + Math.sin(own.dir) * 2.5; } }
    if (this.lb && Math.hypot(this.lb[0] - bx, this.lb[1] - bz) < 6) { const k = Math.min(1, dt * 22) || 1; bx = lerp(this.lb[0], bx, k); bz = lerp(this.lb[1], bz, k); } this.lb = [bx, bz];
    const r = .92 * (1 + by * .075); this.ballM.position.set(bx, 3.4 + by * 1.3, bz); this.ballM.scale.setScalar(r); this.ballO.position.set(bx, 2.4 + by * .4, bz); this.ballO.scale.setScalar(r); this.bs = this.project(bx, bz);
    const jump = m.phase === 'goal' ? 1 : Math.max(0, m.danger - .55) * .5; if (jump > .02 && !o.calm) { const cr = this.crowd, st = this.seats, e = this.fr = ((this.fr || 0) + 1) % 2; for (let i = e; i < st.length; i += 2) { const p = st[i]; this.m4.makeTranslation(p[0], p[1] + .5 + Math.abs(Math.sin(this.time * 7 + p[3])) * jump * 1.2, p[2] + Math.sin(this.time * 6 + p[3]) * jump * .35); cr.setMatrixAt(i, this.m4); } cr.instanceMatrix.needsUpdate = true; }
    this.R.render(this.s, this.cam);
  }
  project(x, z) { const f = this.o.flip ? -1 : 1, [u, v] = this.tall ? [z * f, x * f] : [x * f, -z * f]; return [(u / this.hw * .5 + .5) * this.cw, (.5 - v / this.hh * .5) * this.ch]; }
  dispose() { this.s.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); this.R.dispose(); if (this.R.forceContextLoss) this.R.forceContextLoss(); }
}

class Scene2D { // flat fallback, same interface
  constructor(c, o) { this.c = c; this.o = o; this.x = c.getContext('2d'); this.bg = pitchCanvas(8); }
  resize(w, h) { const r = Math.min(devicePixelRatio, 2); this.c.width = w * r; this.c.height = h * r; this.r = r; this.cw = w; this.ch = h; this.tall = h > w; const n = this.tall ? [W + 4.6, L + 5] : [L + 5, W + 4.6]; this.k = Math.min(w / n[0], h / n[1]) / 2; }
  render(m, prev, al, dt, fx = { a: 1 }) {
    const x = this.x, f = this.o.flip ? -1 : 1, k = this.k; x.setTransform(this.r, 0, 0, this.r, 0, 0); x.fillStyle = '#4a5560'; x.fillRect(0, 0, this.cw, this.ch); x.translate(this.cw / 2, this.ch / 2); if (this.tall) x.rotate(-Math.PI / 2); x.scale(k * f, k * f); x.drawImage(this.bg, -L - 8, -W - 7, L * 2 + 16, W * 2 + 14);
    this.nt = this.nt || {}; const rot = -(this.tall ? -Math.PI / 2 : 0) + (f < 0 ? Math.PI : 0); if (fx.a < .05) return; x.fillStyle = 'rgba(255,255,255,.8)'; for (const q of fx.dots || []) { x.beginPath(); x.arc(q[0], q[1], .5, 0, 7); x.fill(); } for (const p of m.P) { if (p.off) continue; x.globalAlpha = fx.a * (!fx.focus || fx.focus.has(p.id) ? 1 : .3); const id = p.team + '-' + p.no; const t = this.nt[id] || (this.nt[id] = token(this.o.kits[p.team], p.no, !p.k)); x.save(); x.translate(p.x, p.y); x.rotate(rot); x.drawImage(t, -2.15, -2.15, 4.3, 4.3); x.restore(); } x.globalAlpha = fx.a;
    x.fillStyle = '#14141a'; x.beginPath(); x.arc(m.ball.x, m.ball.y, 1.2 + m.ball.z * .06, 0, 7); x.fill();
    x.fillStyle = '#ffe83d'; x.beginPath(); x.arc(m.ball.x, m.ball.y, .85 + m.ball.z * .05, 0, 7); x.fill(); x.globalAlpha = 1; this.bs = this.project(m.ball.x, m.ball.y);
  }
  project(x, z) { const f = this.o.flip ? -1 : 1, k = this.k; return this.tall ? [this.cw / 2 + z * f * k, this.ch / 2 - x * f * k] : [this.cw / 2 + x * f * k, this.ch / 2 + z * f * k]; }
  dispose() {}
}
window.makeScene = (canvas, o) => { if (window.THREE) { try { return new Scene3D(canvas, o); } catch (e) { console.warn('WebGL unavailable', e); const c = canvas.cloneNode(); canvas.replaceWith(c); canvas = c; } } return new Scene2D(canvas, o); };
})();
