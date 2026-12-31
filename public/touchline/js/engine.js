/* Match engine. 22 agents and a ball, stepped every 0.1s. No drawing in here, so the same code
   runs the match you watch and the match you skip.
   x runs along the pitch (-52.5..52.5), y across it (-34..34). Home attacks +x, away attacks -x.
   A match is 480 simulated seconds, shown on a 90 minute clock. */
(function (root) {
const L = 52.5, W = 34, HALF = 240, DT = 0.1, G = 9.8, DRAG = 0.5;

// slot: [position, depth 0..1, side -1 left..1 right, default duty -1 defend 0 support 1 attack]
const FORMATIONS = {
  '4-3-3':   [['GK',0,0,0],['RB',.2,.78,0],['CB',.06,.27,-1],['CB',.06,-.27,-1],['LB',.2,-.78,0],['DM',.3,0,-1],['CM',.48,.36,0],['CM',.48,-.36,0],['RW',.82,.76,1],['ST',.98,0,1],['LW',.82,-.76,1]],
  '4-2-3-1': [['GK',0,0,0],['RB',.2,.78,0],['CB',.06,.27,-1],['CB',.06,-.27,-1],['LB',.2,-.78,0],['DM',.34,.24,-1],['DM',.34,-.24,0],['RW',.74,.76,1],['AM',.7,0,1],['LW',.74,-.76,1],['ST',.98,0,1]],
  '4-4-2':   [['GK',0,0,0],['RB',.16,.76,0],['CB',.06,.26,-1],['CB',.06,-.26,-1],['LB',.16,-.76,0],['RW',.56,.78,0],['CM',.42,.22,0],['CM',.42,-.22,-1],['LW',.56,-.78,0],['ST',.94,.2,1],['ST',.98,-.2,1]],
  '3-5-2':   [['GK',0,0,0],['CB',.08,.42,-1],['CB',.04,0,-1],['CB',.08,-.42,-1],['RB',.44,.9,0],['DM',.32,0,-1],['CM',.52,.32,0],['CM',.52,-.32,0],['LB',.44,-.9,0],['ST',.94,.2,1],['ST',.98,-.2,1]],
  '3-4-3':   [['GK',0,0,0],['CB',.08,.42,-1],['CB',.04,0,-1],['CB',.08,-.42,-1],['RB',.44,.88,0],['CM',.42,.22,0],['CM',.42,-.22,-1],['LB',.44,-.88,0],['RW',.82,.6,1],['ST',.98,0,1],['LW',.82,-.6,1]],
};
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const hyp = Math.hypot;
/* What the player sets: form, ment -1 defend / 0 / 1 attack, block 0 low / 1 / 2 high press,
   counter true/false, pass 0 short / 1 mixed / 2 long, duty[11]. The rest is derived here. */
const norm = t => ({ ...t, ment: t.m2 != null ? t.m2 : t.ment * 1.5, m2: t.m2 != null ? t.m2 : t.ment * 1.5, press: t.block, line: t.block, tempo: t.counter ? 1.5 : 1, width: 1, style: t.pass });

class Match {
  // team: {name, xi:[11 player], bench:[player], tac, fam 0..100, human}
  // player: {id, name, no, at:[pac,sho,pas,dri,tac,str,sta,men,gk], fit 0..100}
  constructor(home, away, rng, opt = {}) {
    this.adv = opt.adv == null ? .02 : opt.adv; this.cup = !!opt.cup;
    this.r = rng || Math.random;
    this.t = 0; this.half = 1; this.phase = 'dead'; this.line = [0, 0]; this.events = []; this.shots = [];
    this.score = [0, 0]; this.danger = 0; this.passId = 0; this.dead = null; this.goalT = 0;
    this.teams = [home, away].map((t, i) => ({
      name: t.name, s: i ? -1 : 1, i, tac: norm(t.tac), fam: t.fam, human: !!t.human, bench: t.bench.slice(), subs: 0, talk: 0,
      st: { poss: 0, shots: 0, on: 0, xg: 0, corners: 0, fouls: 0, passes: 0, passOk: 0, yellow: 0, red: 0, tackles: 0, offs: 0, lost: [0, 0, 0] },
    }));
    this.P = [];
    [home, away].forEach((t, i) => t.xi.forEach((p, k) => this.P.push(this.mk(p, i, k))));
    this.used = this.P.slice();
    this.ball = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, own: null, last: null, tgt: null, pass: null, shot: null };
    this.place(true);
    this.restart('kick', 0, 0, 0, 1.2);
  }
  mk(p, i, k) {
    const sl = FORMATIONS[this.teams[i].tac.form][k][0]; return { pick: p, id: p.id, name: p.name, no: p.no, look: p.look, qk: p.qk, src: p.src, at: p.atFor ? p.atFor(sl) : p.at, team: i, k, x: 0, y: 0, vx: 0, vy: 0, dir: i ? Math.PI : 0,
      en: p.fit == null ? 100 : p.fit, rt: 6.4, g: 0, a: 0, yc: 0, off: false, hurt: 0, cd: 0, stun: 0, think: 0, tried: -1, run: 0, runCd: this.r() * 6,
      from: this.t, to: null, kick: 0, dive: 0, jx: 0, jy: 0, jt: 0, sh: 0, tk: 0 };
  }
  slot(p) { return FORMATIONS[this.teams[p.team].tac.form][p.k]; }
  duty(p) { const d = this.teams[p.team].tac.duty; return d && d[p.k] != null ? d[p.k] : this.slot(p)[3]; }
  // attribute 0..1 after tiredness, familiarity and team talk
  q(p, a) {
    const T = this.teams[p.team];
    const tired = p.en > 65 ? 1 : 1 - (65 - p.en) * (a === 0 ? .0062 : .0042);
    return clamp((.6 + (p.at[a] / 20 - .6) * .62) * tired * (.93 + T.fam * .0009) * (1 + T.talk * .025) * (T.i ? 1 : 1 + this.adv) * (p.qk === 'slow' ? (this.half === 1 ? .95 : 1.05) : p.qk === 'supersub' && p.from > 0 ? 1.09 : 1), .05, 1.12);
  }
  min() { return Math.min(this.half === 1 ? 45 : 90, Math.floor((this.half === 1 ? 0 : 45) + this.t / HALF * 45) + 1); }
  ev(type, team, p, p2, x) { const e = { min: this.min(), type, team, p, p2, x }; this.events.push(e); return e; }
  live(i) { return this.P.filter(p => p.team === i && !p.off); }
  near(x, y, i, skip) {
    let b = null, bd = 1e9;
    for (const p of this.P) if (p.team === i && !p.off && p !== skip) { const d = hyp(p.x - x, p.y - y); if (d < bd) { bd = d; b = p; } }
    return [b, bd];
  }
  gk(i) { return this.P.find(p => p.team === i && p.k === 0 && !p.off) || this.live(i)[0]; }

  place(snap) {
    for (const p of this.P) {
      const [pos, d, y] = this.slot(p), s = this.teams[p.team].s;
      p.hx = s * (pos === 'GK' ? -49 : Math.min(-1, -36 + d * 36)); p.hy = s * y * 26;
      if (snap) { p.x = p.hx; p.y = p.hy; p.vx = p.vy = 0; }
    }
  }
  restart(type, team, x, y, wait) {
    const b = this.ball;
    b.x = clamp(x, -L, L); b.y = clamp(y, -W, W); b.z = b.vx = b.vy = b.vz = 0; b.own = b.tgt = b.pass = b.shot = null;
    let taker;
    if (type === 'goalkick') taker = this.gk(team);
    else if (type === 'pen' || type === 'free' || type === 'corner') {
      const c = this.live(team).filter(p => p.k !== 0), sc = p => type === 'pen' ? p.at[1] : p.at[2] + p.at[1] * .3 + (p.qk === 'deadball' ? 6 : 0) - hyp(p.x - x, p.y - y) * (type === 'free' ? .25 : .03);
      taker = c.reduce((a, p) => sc(p) > sc(a) ? p : a);
    } else if (type === 'kick') taker = this.live(team).reduce((a, p) => this.slot(p)[1] > this.slot(a)[1] ? p : a);
    else taker = this.live(team).filter(p => p.k).reduce((a, p) => hyp(p.x - x, p.y - y) < hyp(a.x - x, a.y - y) ? p : a);
    if (type === 'pen' && this.taker && this.taker.team === team && !this.taker.off) taker = this.taker;
    this.phase = 'dead'; this.dead = { type, team, x: b.x, y: b.y, t: wait, taker };
    if (type === 'kick') this.place(false);
  }

  /* ---------- one tick ---------- */
  step() {
    if (this.phase === 'ht' || this.phase === 'ft') return;
    const dt = DT;
    if (this.phase === 'pens') return this.shootout(dt);
    if (this.phase === 'goal') {
      this.goalT -= dt; this.celebrate(dt);
      if (this.goalT <= 0) { if (this.t >= HALF + this.added()) return this.whistle(); this.restart('kick', this.goalNext, 0, 0, 3.4); }
      return;
    }
    this.t += dt;
    const b = this.ball;
    if (this.phase === 'dead') {
      this.dead.t -= dt; this.targets(); this.moveAll(dt);
      const k = this.dead.taker;
      if (k.off) return this.restart(this.dead.type, this.dead.team, this.dead.x, this.dead.y, 1);
      if (this.dead.t <= 0) {
        if (this.t >= HALF + this.added() && this.dead.type !== 'pen') return this.whistle();
        const d = this.dead; k.x = d.x; k.y = d.y; k.vx = k.vy = 0; this.dead = null; this.phase = 'play';
        b.own = k; b.last = k; k.forced = d.type; k.think = 0; this.decide(k);
      }
      return;
    }
    const own = b.own;
    if (own) this.teams[own.team].st.poss += dt; else if (b.last) this.teams[b.last.team].st.poss += dt;
    for (const T of this.teams) if (T.cnt > 0) T.cnt -= dt;
    this.targets(); this.moveAll(dt);
    if (b.own) this.carry(b.own, dt); else this.fly(dt);
    const ax = b.last ? b.x * this.teams[b.last.team].s : 0;
    const dz = b.shot ? 1 : clamp((ax - 18) / 22, 0, 1); this.danger += (dz - this.danger) * .12;
    if (b.own && b.own === this.hog) { if ((this.hogT += dt) > 5) { this.hogT = 0; this.clear(b.own); } } else { this.hog = b.own; this.hogT = 0; } // nobody keeps it for ever
    const over = this.t - HALF - this.added(); if (this.phase === 'play' && ((over >= 0 && !b.shot && ax < 26) || (over > 8 && !b.shot) || over > 14)) return this.whistle();
    this.manage();
  }
  added() { return this.half === 1 ? 5 : 14; }
  whistle() {
    if (this.half === 1) {
      this.phase = 'ht'; this.ev('ht', 0);
    } else {
      if (this.cup && this.score[0] === this.score[1]) {
        this.phase = 'pens'; this.so = { k: [[], []], n: this.r() < .5 ? 0 : 1, first: 0, st: 'set', t: 2.5 }; this.so.first = this.so.n;
        this.so.order = [0, 1].map(i => this.live(i).filter(p => p.k).sort((a, c) => c.at[1] + c.at[7] * .5 - a.at[1] - a.at[7] * .5)); this.ev('pens', 0); this.soSet(); return;
      }
      this.end();
    }
  }
  soSet() {
    const o = this.so, i = o.n, b = this.ball; o.p = o.order[i][o.k[i].length % o.order[i].length]; o.gk = this.gk(1 - i);
    Object.assign(b, { x: L - 11, y: 0, z: 0, vx: 0, vy: 0, vz: 0, own: null, shot: null, tgt: null, pass: null });
    for (const p of this.P) { if (p.off) continue; p.tx = -4 + p.team * 3; p.ty = (p.k - 5) * 2.2; p.sp = 1; } this.gk(i).tx = 20; this.gk(i).ty = 24;
    o.gk.tx = L - .6; o.gk.ty = 0; o.p.tx = L - 15; o.p.ty = 1.5; if (o.k[0].length + o.k[1].length === 0) for (const p of this.P) { p.x = p.tx; p.y = p.ty; }
  }
  shootout(dt) {
    const o = this.so, b = this.ball, r = this.r; o.t -= dt; this.danger = 1;
    if (o.st === 'set') { if (o.t < .5) { o.p.tx = L - 11.8; o.p.ty = 0; o.p.sp = .9; } }
    else if (b.x < L + 1.4 && !(o.res === 'save' && b.x > L - 1)) { b.x += b.vx * dt; b.y += b.vy * dt; b.z = Math.max(0, b.z + b.vz * dt); } else b.vx = 0;
    this.moveAll(dt); if (o.t > 0) return;
    if (o.st === 'set') {
      const g = clamp(.76 + (this.q(o.p, 1) - .62) * .5 + (this.q(o.p, 7) - .62) * .3 - (o.gk.k ? -.1 : this.q(o.gk, 8) - .62) * .5, .45, .94), x = r(); o.res = x < g ? 'goal' : r() < .65 ? 'save' : 'wide';
      const side = r() < .5 ? -1 : 1, ty = o.res === 'wide' ? side * (4.2 + r() * 2) : side * (o.res === 'goal' ? 2 + r() * 1.4 : 1 + r() * 1.6), v = 24; this.kickBall(o.p, v, ty / 11 * v, 1 + r() * 3); o.gk.dive = 1; o.gk.dd = o.res === 'goal' && r() < .6 ? -side : side; o.gk.tx = L - .6; o.gk.ty = o.gk.dd * Math.min(2.8, Math.abs(ty)); o.gk.sp = 1.7; o.st = 'fly'; o.t = 1.7; return;
    }
    o.k[o.n].push(o.res === 'goal' ? 1 : 0); this.ev('penkick', o.n, o.p, null, { res: o.res });
    const [a, c] = o.k.map(k => k.reduce((q, v) => q + v, 0)), la = 5 - o.k[0].length, lc = 5 - o.k[1].length;
    if (la <= 0 && lc <= 0 ? o.k[0].length === o.k[1].length && a !== c : a > c + Math.max(0, lc) || c > a + Math.max(0, la)) { this.pens = [a, c]; this.end(); return; }
    o.n = 1 - o.n; o.st = 'set'; o.t = 2.2; this.soSet();
  }
  end() {
    {
      this.phase = 'ft'; this.ev('ft', 0);
      for (const p of this.used) { if (p.to == null) p.to = this.t + HALF; if (this.score[1 - p.team] === 0 && p.k < 6) p.rt += .4; p.rt += this.score[p.team] > this.score[1 - p.team] ? .2 : this.score[p.team] < this.score[1 - p.team] ? -.15 : 0; p.rt = clamp(p.rt, 3, 10); }
    }
  }
  second() {
    this.half = 2; this.t = 0; for (const p of this.P) p.en = Math.min(100, p.en + 4);
    this.place(true); this.restart('kick', 1, 0, 0, 1.2);
  }

  /* ---------- where everyone wants to be ---------- */
  targets() {
    const b = this.ball, dead = this.dead, poss = dead ? dead.team : b.own ? b.own.team : b.last ? b.last.team : 0;
    if (dead && dead.type === 'kick') { for (const p of this.P) { p.tx = p.hx; p.ty = p.hy; p.sp = 1.25; } dead.taker.tx = -this.teams[dead.team].s * .6; dead.taker.ty = 0; return; }
    const line = [0, 1].map(i => { // offside line the attackers of team i must respect, in their own direction
      const s = this.teams[i].s, xs = this.P.filter(p => p.team !== i && !p.off).map(p => p.x * s).sort((a, c) => c - a);
      return Math.max(xs[1] || 0, b.x * s, 0);
    });
    this.line = line;
    for (const T of this.teams) {
      const s = T.s, has = T.i === poss, bx = b.x * s, by = b.y * s, tc = T.tac;
      let back, len, wid;
      if (has) { back = clamp(bx * (tc.counter && !(T.cnt > 0) ? .55 : .62) - 24 + tc.ment * 2.5 + (tc.line - 1) * .8, -40, 12); len = 44 + tc.ment * 2; wid = 27 + tc.width * 2.5; }
      else { back = clamp(bx * .62 - 23 + (tc.line - 1) * (tc.line > 1 ? 2.6 : 3.4) + tc.ment * 1.6, -44, 2 + tc.line * 3); len = 33 - (tc.press - 1) * 1; wid = 19 + tc.width * 1; }
      if (!has && bx < -28) { back = -46 + (bx + 52) * .22; len = 27; }
      const chaos = (100 - T.fam) * .016;
      for (const p of this.P) {
        if (p.team !== T.i || p.off) continue;
        const [pos, d, sd] = this.slot(p), du = this.duty(p);
        p.jt -= DT; if (p.jt <= 0) { p.jt = 2 + this.r() * 2; p.jx = (this.r() - .5) * (4 + chaos * 5); p.jy = (this.r() - .5) * (5 + chaos * 5); }
        let tx, ty; p.sp = .78;
        if (pos === 'GK') {
          const gx = -L, dx = bx - gx, dd = hyp(dx, by) || 1, out = clamp(dd * .12, 1, has ? 14 : 5.5);
          tx = gx + dx / dd * out; ty = by / dd * out; p.sp = .7;
        } else {
          const dd = d + (has ? du * .11 : du * .035);
          tx = back + dd * len + p.jx; ty = sd * wid + by * (has ? .16 : .42) + p.jy;
          if (has) {
            // runs in behind
            p.runCd -= DT; if (p.run > 0) p.run -= DT;
            else if (p.runCd <= 0 && d > .4 && bx > -22) { p.run = 1.8 + this.r(); p.runCd = 6 + this.r() * 6 - du * 2.4 - tc.ment * .5; p.ry = ty + (this.r() - .5) * 16; }
            if (p.run > 0) { tx = Math.max(tx, line[T.i] + 5); ty = clamp(p.ry, -26, 26); p.sp = 1; }
            if (bx > 24 && d > .6) { tx = Math.max(tx, 38 + (d - .6) * 14 + p.jx * .7); ty = ty * .62; p.sp = .95; }
            const lim = line[T.i] - .6 + (p.run > 0 ? (1 - this.q(p, 7)) * 6 : 0);
            if (tx > lim && !(dead && dead.type === 'corner')) tx = lim;
            if (b.own && b.own !== p) { const ox = b.own.x * s, oy = b.own.y * s, q = hyp(tx - ox, ty - oy); if (q < 8) { ty += (ty > oy ? 1 : -1) * (8 - q); } }
          }
        }
        p.tx = clamp(tx, -L + .4, L - 1) * s; p.ty = clamp(ty, -W + 1, W - 1) * s;
      }
    }
    const D = this.teams[1 - poss], s = D.s, defs = this.live(D.i).filter(p => p.k), atk = this.live(poss).filter(p => p.k);
    // marking: most dangerous first, nearest free defender picks up
    const free = new Set(defs);
    atk.filter(p => p !== b.own).sort((a, c) => a.x * s - c.x * s).slice(0, 7).forEach(o => {
      let m = null, md = 1e9; for (const p of free) { const q = hyp(p.tx - o.x, p.ty - o.y) + this.slot(p)[1] * 9; if (q < md) { md = q; m = p; } }
      if (!m || md > 15) return; free.delete(m);
      const deep = -o.x * s, w = clamp(.35 + deep / 60 + (this.q(m, 7) - .6) * .5, .2, .88);
      const gx = -L * s - o.x, gy = -o.y, gd = hyp(gx, gy) || 1;
      m.tx += (o.x + gx / gd * 1.6 - m.tx) * w; m.ty += (o.y + gy / gd * 1.6 - m.ty) * w; m.sp = .9;
    });
    // corners and wide free kicks fill the box
    if (dead && (dead.type === 'corner' || (dead.type === 'free' && dead.x * -s > 28))) {
      const as = -s; let n = 0;
      atk.filter(p => p !== dead.taker).sort((a, c) => (c.at[5] + this.slot(c)[1] * 4) - (a.at[5] + this.slot(a)[1] * 4)).forEach(p => {
        if (dead.type === 'corner' && this.teams[poss].keeperUp && n === 7) { const k = this.gk(poss); k.tx = as * (L - 9); k.ty = -2; k.sp = 1.3; } if (n < 6) { p.tx = as * (L - 5.5 - (n % 3) * 2.6); p.ty = [-5, 0, 5, 3, -3, 8][n]; } else { p.tx = as * (n < 8 ? 30 : 8); p.ty = (n % 2 ? 1 : -1) * 12; } p.sp = 1.15; n++;
      }); n = 0;
      defs.sort((a, c) => c.at[5] - a.at[5]).forEach(p => { if (n < 8) { p.tx = as * (L - 4 - (n % 4) * 2.6); p.ty = [-4, 1, 5, -1, 3, -6, 7, 0][n]; } else { p.tx = as * 26; p.ty = (n % 2 ? 1 : -1) * 9; } p.sp = 1.15; n++; });
    }
    if (dead && dead.type === 'pen') for (const p of this.P) if (!p.off && p !== dead.taker && p.k) { const as = -s; p.tx = as * (L - 18.5 - (p.k % 3) * 1.5); p.ty = -14 + p.k * 2.7 + p.team; p.sp = 1.1; }
    if (dead && dead.type === 'pen') { const g = this.gk(D.i); g.tx = -s * -L; g.tx = -L * s; g.ty = 0; }
    if (dead) {
      dead.taker.tx = dead.x; dead.taker.ty = dead.y; dead.taker.sp = 1.2;
      for (const p of defs) { const q = hyp(p.tx - dead.x, p.ty - dead.y); if (q < 7) { p.tx += (-L * s - dead.x > 0 ? 1 : -1) * (7 - q); } }
      return;
    }
    if (b.own) {
      const c = b.own, press = D.tac.press, bx = b.x * s; // bx: + means ball is in the attackers' own half
      const byT = defs.filter(p => p.stun <= 0).sort((a, e) => hyp(a.x - c.x, a.y - c.y) - hyp(e.x - c.x, e.y - c.y));
      const reach = bx < -6 ? 60 : bx < 12 ? [14, 24, 40][press] : [6, 13, 24][press];
      byT.slice(0, 2).forEach((p, n) => {
        const d = hyp(p.x - c.x, p.y - c.y), r2 = n ? (press === 2 ? 10 : press === 1 ? 7 : 4) + (bx < -30 ? 4 : 0) : reach; if (d > r2) return;
        const gx = -L * s - c.x, gy = -c.y, gd = hyp(gx, gy) || 1, off = n ? 2.4 : d > 4 ? 1.2 : .5;
        p.tx = c.x + c.vx * .35 + gx / gd * off; p.ty = c.y + c.vy * .35 + gy / gd * off; p.sp = 1; p.pressing = n ? .5 : 1;
      });
    } else if (!b.shot) {
      for (const T of this.teams) {
        const list = this.live(T.i).map(p => [p, this.meet(p)]).sort((a, c) => a[1].t - c[1].t);
        list.slice(0, 1).forEach(([p, m]) => { if (p.k === 0 && (Math.abs(m.x) < L - 17 || Math.abs(m.y) > 19) && list[1]) { p = list[1][0]; m = list[1][1]; } p.tx = m.x; p.ty = m.y; p.sp = 1; });
        if (b.tgt && b.tgt.team === T.i && !b.tgt.off) { const m = this.meet(b.tgt); b.tgt.tx = m.x; b.tgt.ty = m.y; b.tgt.sp = 1; }
      }
    }
    if (b.shot) { const g = b.shot.gk; g.tx = b.shot.gx; g.ty = b.shot.gy; g.sp = 1.7; }
  }
  pos(t) { // ball position t seconds from now
    const b = this.ball; let x = b.x, y = b.y, vx = b.vx, vy = b.vy, left = t, air = b.z > .05 || b.vz > 0 ? (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * b.z)) / G : 0;
    const ta = Math.min(left, air); x += vx * ta; y += vy * ta; left -= ta; if (left > 0) { const k = (1 - Math.exp(-DRAG * left)) / DRAG * (air ? .6 : 1); x += vx * k; y += vy * k; }
    return [x, y, air];
  }
  meet(p) {
    const v = this.spd(p); let last;
    for (let t = 0; t <= 4; t += .2) { const [x, y, air] = this.pos(t); last = { x: clamp(x, -L, L), y: clamp(y, -W, W), t }; if (t >= air - .15 && hyp(x - p.x, y - p.y) <= v * t + .8) return last; }
    last.t = 4 + hyp(last.x - p.x, last.y - p.y) / v; return last;
  }
  spd(p) { return 4.7 + this.q(p, 0) * 3.7; }

  moveAll(dt) {
    const c = this.ball.own;
    for (const p of this.P) {
      if (p.off) continue;
      if (p.cd > 0) p.cd -= dt; if (p.kick > 0) p.kick -= dt; if (p.dive > 0) p.dive -= dt;
      if (p.stun > 0) { p.stun -= dt; p.vx *= .8; p.vy *= .8; p.x += p.vx * dt; p.y += p.vy * dt; continue; }
      if (p === c) continue;
      const dx = p.tx - p.x, dy = p.ty - p.y, d = hyp(dx, dy), top = this.spd(p) * p.sp, v = Math.min(top, d * 2.2), a = 9 * dt;
      const wx = d > .05 ? dx / d * v : 0, wy = d > .05 ? dy / d * v : 0, ex = wx - p.vx, ey = wy - p.vy, e = hyp(ex, ey) || 1, k = Math.min(1, a / e);
      p.vx += ex * k; p.vy += ey * k; p.x += p.vx * dt; p.y += p.vy * dt;
      const sp = hyp(p.vx, p.vy), T = this.teams[p.team];
      p.en = Math.max(20, p.en - dt * (.018 + sp * sp * .0011) * (1.5 - p.at[6] / 24) * (p.k ? 1.75 : .4) * (1 + (T.tac.press - 1) * .3 + (T.tac.tempo - 1) * .06));
      const face = sp > 1.2 ? Math.atan2(p.vy, p.vx) : Math.atan2(this.ball.y - p.y, this.ball.x - p.x); p.dir += Math.atan2(Math.sin(face - p.dir), Math.cos(face - p.dir)) * .3;
    }
    // keep bodies apart
    const P = this.P; for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) { const a = P[i], e = P[j]; if (a.off || e.off) continue; const dx = e.x - a.x, dy = e.y - a.y; if (dx > 1.1 || dx < -1.1 || dy > 1.1 || dy < -1.1) continue; const d = hyp(dx, dy) || .01; if (d < 1.1) { const m = (1.1 - d) * .25; a.x -= dx / d * m; a.y -= dy / d * m; e.x += dx / d * m; e.y += dy / d * m; } }
  }

  /* ---------- on the ball ---------- */
  carry(p, dt) {
    const T = this.teams[p.team], s = T.s, b = this.ball;
    if (p.off) { b.own = null; return; }
    // dribble direction: goal, bent away from the nearest defender
    const ax = p.x * s, ay = p.y * s; let gx = L - ax, gy = -ay * clamp((ax - 10) / 40, 0, 1); let gd = hyp(gx, gy) || 1; gx /= gd; gy /= gd;
    let near = 99, nd = null;
    for (const o of this.P) { if (o.team === p.team || o.off || o.stun > 0) continue; const dx = (o.x - p.x) * s, dy = (o.y - p.y) * s, d = hyp(dx, dy); if (d < near) { near = d; nd = o; } if (d < 6 && dx > -1) { const w = (6 - d) / 6; gy -= (dy > 0 ? 1 : dy < 0 ? -1 : (p.k % 2 ? 1 : -1)) * w * .9; gx -= w * .25; } }
    if (Math.abs(ay) > W - 3) gy = -Math.sign(ay) * .4; if (ax > L - 5) { gx = -.1; gy = -Math.sign(ay); }
    gd = hyp(gx, gy) || 1; const v = this.spd(p) * (p.k ? .74 + this.q(p, 3) * .14 : .3) * (near < 3 ? .86 : 1) * (p.hold > 0 ? .35 : 1); if (p.hold > 0) p.hold -= dt;
    p.vx += (gx / gd * v * s - p.vx) * .25; p.vy += (gy / gd * v * s - p.vy) * .25; p.x += p.vx * dt; p.y += p.vy * dt;
    p.dir += Math.atan2(Math.sin(Math.atan2(p.vy, p.vx) - p.dir), Math.cos(Math.atan2(p.vy, p.vx) - p.dir)) * .35;
    p.en = Math.max(20, p.en - dt * .1); b.x = p.x + Math.cos(p.dir) * .85; b.y = p.y + Math.sin(p.dir) * .85; b.z = 0; b.vx = p.vx; b.vy = p.vy;
    if (Math.abs(p.x) > L || Math.abs(p.y) > W) { p.x = clamp(p.x, -L, L); p.y = clamp(p.y, -W, W); }
    if (nd && near < 1.7 && nd.cd <= 0 && p.k) { if (this.tackle(nd, p)) return; }
    p.think -= dt; if (p.think <= 0) { p.press = near; this.decide(p); }
  }
  tackle(d, c) {
    d.cd = 1.15; const D = this.teams[d.team], C = this.teams[c.team], r = this.r;
    const lone = C.side && c.y * C.s * C.side > 8 ? (this.q(d, 4) + this.q(d, 0) < 1.16 ? .16 : -.02) : 0;
    const w = clamp(.25 - lone + (this.q(d, 4) - this.q(c, 3)) * .6 + (this.q(d, 5) - this.q(c, 5)) * .16, .06, .72), x = r();
    if (x < w) {
      D.st.tackles++; d.tk++; d.rt += .07; c.rt -= .05; this.lose(c); c.stun = .5;
      if (r() < .62) this.gain(d); else { this.ball.own = null; this.ball.last = d; this.ball.vx = (r() - .5) * 9; this.ball.vy = (r() - .5) * 9; this.ball.pass = null; this.ball.tgt = null; }
      return true;
    }
    const own = -d.x * D.s, box = own > L - 16.5 && Math.abs(d.y) < 20;
    if (r() < (box ? .034 : .155) * (1.3 - this.q(d, 7) * .5) * (1 + (D.tac.press - 1) * .12)) { this.foul(d, c, box); return true; }
    d.stun = .8; c.rt += .03; return false;
  }
  foul(d, c, box) {
    const D = this.teams[d.team], r = this.r; D.st.fouls++; d.rt -= .08; d.stun = .6;
    this.ev('foul', d.team, d, c); const x = r() * (d.qk === 'hothead' ? .5 : 1);
    if (x < .003 || (x < .06 && d.yc)) { d.yc++; d.off = true; d.red = true; d.to = this.clock(); d.rt -= 1.4; D.st.red++; this.ev('red', d.team, d); }
    else if (x < .15) { d.yc = 1; d.rt -= .25; D.st.yellow++; this.ev('yellow', d.team, d); }
    if (r() < (c.qk === 'glass' ? .06 : .02)) { c.hurt = 1 + Math.floor(r() * r() * 7); this.ev('injury', c.team, c); }
    const as = this.teams[c.team].s;
    if (box) { this.ev('pen', c.team, c, d); this.restart('pen', c.team, as * (L - 11), 0, 4); }
    else this.restart('free', c.team, c.x, c.y, c.x * as > 22 ? 3 : 1.4);
  }
  clock() { return this.t + (this.half - 1) * HALF; }
  lose(p) { const z = p.x * this.teams[p.team].s; this.teams[p.team].st.lost[z < -17 ? 0 : z < 17 ? 1 : 2]++; }
  gain(p) {
    const b = this.ball; if (b.last && b.last.team !== p.team) { p.hold = .3; this.key = null; const C = this.teams[p.team]; if (C.tac.counter && p.x * C.s < 12) { C.cnt = 5; for (const m of this.P) if (m.team === p.team && !m.off && m !== p && this.slot(m)[1] > .5) { m.run = 3.2; m.ry = m.y * C.s * .8; } } }
    b.own = p; b.last = p; b.tgt = b.pass = b.shot = null; b.z = b.vz = 0; p.run = 0;
    const T = this.teams[p.team]; p.think = clamp(.75 - this.q(p, 7) * .35 - (T.tac.tempo - 1) * .16 + this.r() * .35, .15, 1.2);
  }
  // how much a position is worth, in the attacking direction
  val(ax, ay) { const d = hyp(L - ax, ay); return .004 + .30 * Math.exp(-d / 13) + clamp((ax + L) / 105, 0, 1) * .035; }
  xg(p, head) {
    const s = this.teams[p.team].s, dx = Math.max(.5, L - p.x * s), dy = Math.abs(p.y), d = hyp(dx, dy); let x = .9 * Math.exp(-d / 7.8) * Math.pow(dx / d, 1.1), n = 0;
    for (const o of this.P) { if (o.team === p.team || o.off || !o.k) continue; const ox = (o.x - p.x) * s, oy = Math.abs(o.y - p.y - (-p.y) * ox / dx); if (ox > 0 && ox < dx && oy < 1.5) n++; const q = hyp(o.x - p.x, o.y - p.y); if (q < 1.8) x *= .84; }
    const O = this.teams[1 - p.team], ot = O.tac, C = this.teams[p.team], pd = this.live(O.i).filter(o => o.k && this.slot(o)[1] < .25).reduce((a, o, _, z) => a + this.q(o, 0) / z.length, 0);
    x *= clamp(1 + ot.ment * .11 + (ot.line - 1) * (ot.line > 1 ? .4 : .2) + (ot.line - 1) * (this.q(p, 0) - pd - .05) * 1.1 + (ot.counter ? .05 : 0) + (C.cnt > 0 ? .12 + Math.max(0, ot.ment) * .08 + (ot.line - 1) * .4 : 0), .55, 2);
    if (C.side) { const fb = this.live(O.i).find(o => this.slot(o)[0] === (C.side < 0 ? 'RB' : 'LB')); x *= clamp(1 + (.62 - (fb ? this.q(fb, 4) + this.q(fb, 0) : .8) / 2) * 1.6 + .04, .96, 1.25); } // working a weak full back opens better chances
    x *= (C.atk || 1) * (O.open || 1); // late gambles: more bodies forward, more room behind
    p.lane = n; x *= Math.pow(.78, Math.min(3, n)); if (head) x *= .7; return clamp(x, .008, .75);
  }

  decide(p) {
    const T = this.teams[p.team], s = T.s, tc = T.tac, r = this.r, f = p.forced; p.forced = null;
    const ax = p.x * s, ay = p.y * s, ment = this.q(p, 7), noise = (1.15 - ment) * .035;
    if (f === 'pen') return this.shoot(p, .78, false, true);
    if (f === 'corner') return this.cross(p, true);
    const goal = hyp(L - ax, ay);
    const call = f === 'free' ? T.call : null; T.call = null;
    if (f === 'free' && goal < 30 && Math.abs(ay) < 17 && (call ? call === 'shoot' : r() < .6)) return this.shoot(p, .042 + (p.qk === 'deadball' ? .05 : 0), false, true);
    if (call === 'cross') return this.cross(p, true);
    if (f === 'free' && !call && ax > 26 && r() < .8) return this.cross(p, true);
    if (p.k && !f && goal < 33) {
      const x = this.xg(p), want = x * (1.05 + this.q(p, 1) * .45) + (r() - .5) * noise; const th = .044 - tc.ment * .006 - (p.press < 2 ? .012 : 0) + (goal > 20 ? .012 : 0);
      if (want > th || (goal > 17 && goal < 27 && r() < .03)) return this.shoot(p, x);
    }
    if (p.k && !f && ax > 24 && Math.abs(ay) > 12 && r() < .9 + (tc.style - 1) * .06) return this.cross(p, false);
    // pass options
    let best = null, bs = -9; const here = this.val(ax, ay), risk = .5 - tc.ment * .05 + (tc.style === 0 ? .08 : tc.style === 2 ? -.12 : 0);
    for (const m of this.P) {
      if (m === p || m.team !== p.team || m.off) continue; if (!m.k && (ax > 0 || f === 'goalkick')) continue;
      const mx0 = m.x * s; const offs = mx0 > Math.max(this.line[p.team], ax) + .3 && f !== 'throw' && f !== 'goalkick';
      if (offs && r() < .5 + ment * .3) continue;
      for (let kind = 0; kind < 3; kind++) { // 0 to feet, 1 lofted, 2 into space
        if (kind === 2 && (m.run <= 0 || f === 'throw')) continue; if (f === 'throw' && kind === 1) continue;
        let tx = m.x + m.vx * .55, ty = m.y + m.vy * .55; if (kind === 2) { tx = m.x + s * 9; ty = m.y + (Math.abs(m.y) > 12 ? 0 : m.vy * .5); }
        if (Math.abs(tx) > L - 1.5 || Math.abs(ty) > W - .8) continue;
        const dx = tx - p.x, dy = ty - p.y, d = hyp(dx, dy); if (d < 5 || d > (f === 'throw' ? 20 : kind === 1 ? 52 : 34) || (kind === 1 && d < 20)) continue;
        let ps = clamp(1.02 - d * (kind === 1 ? .0105 : .0052) - (1 - this.q(p, 2)) * (.1 + d * .006), .1, .99);
        const v = kind === 1 ? d / (.9 + d * .034) : 8 + DRAG * d;
        for (const o of this.P) {
          if (o.team === p.team || o.off) continue; const ox = o.x - p.x, oy = o.y - p.y, al = clamp((ox * dx + oy * dy) / d, 0, d); if (kind === 1 && al < d * .72) continue; if (al < 1.5 && kind !== 1) { if (hyp(ox, oy) < 1.6) ps *= .94; continue; }
          const pr = hyp(ox - dx / d * al, oy - dy / d * al), t = al / (v * .85), m2 = pr - Math.max(0, t - .35) * 4.1 - .8; if (m2 < 3) ps *= 1 / (1 + Math.exp(-(m2 + 1.0) * 1.7));
        }
        const vx = this.val(tx * s, ty * s), prog = tx * s - ax;
        let sc = ps * vx * (1 + (kind === 2 ? .35 : 0)) - (1 - ps) * (risk * .085 + this.val(-tx * s, ty) * .7) + (prog > 0 ? .0011 : .0003) * prog * (tc.style === 2 ? 1.6 : tc.style === 0 ? .6 : 1) * (T.cnt > 0 ? 1.9 : tc.counter ? .85 : 1);
        if (kind === 1) sc += (tc.style - 1) * .008 - .004; if (d < 16) sc += (1 - tc.style) * .004; if (T.side && ty * s * T.side > 9) sc += .004; sc += ps * .034 + (r() - .5) * noise;
        if (sc > bs) { bs = sc; best = { m, tx, ty, d, kind, ps, offs }; }
      }
    }
    const room = p.press == null ? 9 : p.press, keep = p.k && !f ? here * 1.02 + .012 + clamp(room - 3, -2, 6) * .0042 + (this.q(p, 3) - .6) * .03 + this.duty(p) * .003 + (r() - .5) * noise : -9;
    if (!f && p.k && ax < -30 && room < 2.5 && (!best || best.ps < .7) && r() < .75) return this.clear(p);
    if (!best) return f ? this.clear(p) : (p.think = .3, undefined);
    if (keep > bs) { p.think = .3 + r() * .3; return; }
    this.pass(p, best);
  }
  kickBall(p, vx, vy, vz) { const b = this.ball; b.own = null; b.last = p; b.vx = vx; b.vy = vy; b.vz = vz; b.z = vz ? .3 : 0; b.shot = null; p.kick = .3; p.cd = Math.max(p.cd, .4); p.tried = ++this.passId; p.tt = this.t; b.id = this.passId; p.dir = Math.atan2(vy, vx); }
  pass(p, o) {
    const T = this.teams[p.team], r = this.r, b = this.ball; T.st.passes++;
    if (o.offs) { T.st.offs++; this.ev('offside', p.team, o.m); return this.restart('free', 1 - p.team, o.m.x, o.m.y, 1.2); }
    const sd = (1.1 - this.q(p, 2)) * (.016 + (T.tac.tempo) * .006) * (p.press < 2 ? 1.5 : 1) * (o.kind === 1 ? 1.35 : 1), a = Math.atan2(o.ty - p.y, o.tx - p.x) + this.g() * sd * 1.9, d = o.d * (1 + this.g() * sd * 1.4);
    if (o.kind === 1) { const t = .9 + d * .034; this.kickBall(p, Math.cos(a) * d / t, Math.sin(a) * d / t, G * t / 2); }
    else { const v = Math.min(25, (o.kind === 2 ? 6 : 8) + DRAG * d); this.kickBall(p, Math.cos(a) * v, Math.sin(a) * v, 0); }
    b.tgt = o.m; b.pass = { from: p, to: o.m, kind: o.kind };
  }
  cross(p, set) {
    const T = this.teams[p.team], s = T.s, r = this.r, c = this.live(p.team).filter(m => m !== p && m.x * s > L - 20 && Math.abs(m.y) < 17);
    T.st.passes++; const m = c.length ? c[Math.floor(r() * c.length)] : null, q = 1.15 - this.q(p, 2);
    const tx = (m ? m.x + m.vx * .8 : s * (L - 9)) + this.g() * 6 * q, ty = (m ? m.y + m.vy * .8 : -p.y * .1) + this.g() * 6 * q, d = hyp(tx - p.x, ty - p.y), t = .75 + d * .024;
    this.kickBall(p, (tx - p.x) / t, (ty - p.y) / t, 1.7 / t + G * t / 2); this.ball.tgt = m; this.ball.pass = { from: p, to: m, kind: 1, cross: true, set };
  }
  clear(p) { const s = this.teams[p.team].s, r = this.r, d = 30 + r() * 18, a = (r() - .5) * 1.3 + (p.y > 0 ? .25 : -.25) * s, t = .9 + d * .034; this.kickBall(p, s * Math.cos(a) * d / t, Math.sin(a) * d / t, G * t / 2); this.ball.pass = null; this.ball.tgt = null; }
  g() { return (this.r() + this.r() + this.r() - 1.5) * 1.15; }

  shoot(p, xg, head, set) {
    const T = this.teams[p.team], O = this.teams[1 - p.team], s = T.s, r = this.r, k = this.gk(O.i), b = this.ball;
    const pen = set && xg > .7, skill = (head ? (this.q(p, 1) + this.q(p, 5)) / 2 : this.q(p, 1)); let od = xg / (1 - xg) * Math.exp((skill - .62) * 1.7 - ((k.k ? .1 : this.q(k, 8)) - .62) * 1.9 + .26);
    const pg = pen ? clamp(.76 + (skill - .62) * .4 - (this.q(k, 8) - .62) * .4, .5, .93) : od / (1 + od);
    T.st.shots++; T.st.xg += xg; p.sh++; const roll = r(); let out;
    if (roll < pg) out = 'goal'; else { const n = pen || set ? 0 : (p.lane || 0), x = r(); const bl = pen ? 0 : set ? .22 : Math.min(.55, .14 + n * .13); out = x < bl ? 'block' : x < bl + (1 - bl) * (pen ? .3 : .62 - (skill - .6) * .25) ? (r() < .06 ? 'post' : 'wide') : 'save'; }
    const on = out === 'goal' || out === 'save'; if (on) { T.st.on++; p.rt += .1; }
    const d = Math.max(1, L - p.x * s), spd = head ? 15 : 22 + r() * 7; let ty, tz;
    if (on) { ty = (r() < .5 ? -1 : 1) * (out === 'goal' ? 1.6 + r() * 1.8 : r() * 2.8); tz = r() * r() * 2.1 + .15; } else if (out === 'post') { ty = r() < .5 ? -3.68 : 3.68; tz = r() * 1.8; } else { ty = (r() < .5 ? -1 : 1) * (4.2 + r() * r() * 7); tz = .5 + r() * 3.4; if (r() < .3) { ty = (r() - .5) * 6; tz = 2.9 + r() * 2; } }
    const gx = L * s, dist = hyp(gx - p.x, ty - p.y), t = dist / spd, prev = b.pass0 || this.key, assist = !set && prev && prev !== p && prev.team === p.team ? prev : null; if (assist) assist.rt += .1;
    this.kickBall(p, (gx - p.x) / t, (ty - p.y) / t, (tz - .3) / t + G * t / 2);
    const gk = k, reach = clamp((k.x * s - 0) ? (L - Math.abs(k.x)) : 1, .6, 6), at = 1 - reach / d, ky = p.y + (ty - p.y) * clamp(at, 0, 1);
    b.shot = { p, out, xg, ty, tz, assist, gk, t, d, gx: gx - s * reach, gy: out === 'goal' ? k.y + (ky - k.y) * (.25 + r() * .45) * (r() < .16 ? -1 : 1) : out === 'save' ? ky : k.y + (clamp(ky, -4, 4) - k.y) * .6, reach, head, pen };
    k.dive = t + .5; k.dd = Math.sign(b.shot.gy - k.y) || 1;
    if (out === 'block') { const q = this.P.filter(o => o.team === O.i && !o.off && o.k && (o.x - p.x) * s > 0).sort((a, c) => hyp(a.x - p.x, a.y - p.y) - hyp(c.x - p.x, c.y - p.y))[0]; b.shot.by = q; b.shot.bd = q ? Math.min(hyp(q.x - p.x, q.y - p.y), dist * .8) : 3; }
    b.shot.sx = p.x; b.shot.sy = p.y; this.shots.push({ team: T.i, x: p.x * s, y: p.y * s, xg, out, p, min: this.min(), head: !!head });
    if (!on || xg > .3) p.rt -= on ? .05 : xg * .5; this.ev('shot', T.i, p, null, { xg, out });
  }

  /* ---------- loose ball ---------- */
  fly(dt) {
    const b = this.ball, r = this.r; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.z > 0 || b.vz > 0) { b.vz -= G * dt; b.z += b.vz * dt; if (b.z <= 0) { b.z = 0; if (b.vz < -3 && !b.shot) { b.vz *= -.42; } else b.vz = 0; b.vx *= .72; b.vy *= .72; } }
    else if (!b.shot) { const k = Math.exp(-DRAG * dt); b.vx *= k; b.vy *= k; }
    if (b.shot) return this.flyShot();
    if (Math.abs(b.y) > W) { const tm = 1 - b.last.team; this.miss(); return this.restart('throw', tm, clamp(b.x, -L + 1, L - 1), Math.sign(b.y) * W, 1); }
    if (Math.abs(b.x) > L) {
      this.miss(); const end = b.x > 0 ? 1 : -1, att = end > 0 ? 0 : 1; // team attacking this end
      if (b.last.team === att) return this.restart('goalkick', 1 - att, end * (L - 6), 6, 1.6);
      return this.corner(att, end);
    }
    if (b.z > 2.5) return;
    const high = b.z > 1.0, c = [];
    for (const p of this.P) { if (p.off || p.stun > 0 || (p.tried === b.id && this.t - p.tt < .6 && this.t >= p.tt)) continue; const d = hyp(p.x - b.x, p.y - b.y); if (d < (high ? 1.5 : 1.15) + (p.k ? 0 : .7)) c.push([p, d]); }
    if (!c.length) return;
    if (high || (b.pass && b.pass.kind === 1)) { // aerial contest
      let best = null, bs = -9; for (const [p, d] of c) { const keeper = !p.k && Math.abs(p.x) > L - 12; const q = (keeper ? this.q(p, 8) * 1.1 + .25 : this.q(p, 5) * .8 + this.q(p, 7) * .2) + r() * .7 - d * .12 + (b.pass && b.pass.cross && p.team === b.last.team ? .1 : 0); p.tried = b.id; p.tt = this.t; if (q > bs) { bs = q; best = p; } }
      this.took(best); const T = this.teams[best.team], s = T.s, att = best.x * s > L - 15 && Math.abs(best.y) < 14;
      if (!best.k) return this.gain(best);
      if (att && best.team === b.last.team) { const hd = b.pass && b.pass.cross ? r() < .74 : b.z > .9; b.last = best; return this.shoot(best, this.xg(best, hd), hd); }
      if (high && best.x * s < -L + 20) { if (best.x * s < -L + 13 && r() < .36) return this.corner(1 - best.team, -s); return this.clear(best); }
      if (b.pass && b.pass.cross && best.team !== b.last.team && best.x * s < -L + 14 && r() < .3) return this.corner(1 - best.team, -s);
      if (high && r() < .45) { const v = 7 + r() * 5, a = Math.atan2(0, s) + (r() - .5) * 2; this.kickBall(best, Math.cos(a) * v, Math.sin(a) * v, 0); return; }
      return this.gain(best);
    }
    c.sort((a, e) => a[1] - e[1]);
    for (const [p] of c) {
      p.tried = b.id; p.tt = this.t; const sp = hyp(b.vx, b.vy), mate = b.last && p.team === b.last.team;
      const ok = !b.pass ? .9 : mate ? clamp(1.0 - sp * .006 + (this.q(p, 3) - .6) * .15, .7, .995) : clamp(.24 - sp * .01 + this.q(p, 4) * .25 + this.q(p, 7) * .12, .15, .9);
      if (r() < ok) { this.took(p); return this.gain(p); }
      if (mate) { p.rt -= .03; b.vx *= .4; b.vy = b.vy * .4 + (r() - .5) * 4; b.tgt = null; return; }
      if (r() < .4) { b.vx = b.vx * .5 + (r() - .5) * 5; b.vy = b.vy * .5 + (r() - .5) * 5; b.last = p; b.pass = null; b.tgt = null; return; }
    }
  }
  took(p) {
    const b = this.ball; if (!b.pass) return; const f = b.pass.from;
    if (p.team === f.team) { this.teams[f.team].st.passOk++; f.rt += .006; this.key = f; } else { this.lose(f); f.rt -= .02; p.rt += .035; this.key = null; }
  }
  miss() { const b = this.ball; if (b.pass) { this.lose(b.pass.from); b.pass.from.rt -= .02; } }
  corner(team, end) { this.teams[team].st.corners++; this.ev('corner', team); this.restart('corner', team, end * L, (this.ball.y > 0 ? 1 : -1) * W, 3); }
  flyShot() {
    const b = this.ball, h = b.shot, s = this.teams[h.p.team].s, O = 1 - h.p.team, r = this.r, gone = hyp(b.x - h.sx, b.y - h.sy);
    if (h.out === 'block' && gone >= h.bd) { const q = h.by || h.p; q.rt += .06; this.ev('block', O, q, h.p); b.shot = null; b.pass = b.tgt = null; b.last = q; if (r() < .5) { this.ball.y = b.y; return this.corner(h.p.team, s); } b.vx *= -.25; b.vy = (r() - .5) * 12; b.vz = 2; b.id = ++this.passId; return; }
    if (h.out === 'save' && b.x * s >= L - h.reach) {
      h.gk.rt += .12 + h.xg * .5; b.shot = null; h.gk.x = b.x; h.gk.y += (b.y - h.gk.y) * .8; const x = r(); this.ev('save', O, h.gk, h.p, { xg: h.xg });
      if (x < .45) { b.last = h.gk; this.gain(h.gk); h.gk.think = 1.2; h.gk.stun = .3; return; }
      if (x < .82) return this.corner(h.p.team, s);
      b.last = h.gk; b.pass = b.tgt = null; b.id = ++this.passId; h.gk.tried = b.id; h.gk.tt = this.t; h.gk.stun = .8; b.vx = -s * (3 + r() * 5); b.vy = (r() - .5) * 12; b.vz = 1; return;
    }
    if (b.x * s < L) return;
    if (h.out === 'post') { this.ev('post', h.p.team, h.p); b.shot = null; b.pass = b.tgt = null; b.x = s * (L - .3); b.vx *= -.4; b.vy = (r() - .5) * 8; b.vz = 0; b.z = 0; b.id = ++this.passId; return; }
    if (h.out === 'goal') {
      const i = h.p.team; this.score[i]++; h.p.g++; h.p.rt += 1; if (h.assist) { h.assist.a++; h.assist.rt += .6; } for (const p of this.live(O)) if (p.k < 6) p.rt -= p.k ? .12 : .22;
      this.phase = 'goal'; this.goalT = 4.6; this.goalNext = O; this.scorer = h.p; b.shot = null; b.vx = s * 2; b.vy *= .1; b.vz = 0; this.danger = 1; this.netS = s;
      this.ev('goal', i, h.p, h.assist, { xg: h.xg, pen: h.pen, head: h.head, score: this.score.slice() }); return;
    }
    if (b.x * s > L + 2.5) { b.shot = null; this.ev('wide', h.p.team, h.p, null, { xg: h.xg }); this.restart('goalkick', O, s * (L - 6), 6, 1.8); }
  }
  celebrate(dt) {
    const b = this.ball, S = this.scorer, s = this.teams[S.team].s; b.x = clamp(b.x + b.vx * dt, -L - 1.7, L + 1.7); b.y = clamp(b.y + b.vy * dt, -3.3, 3.3); b.vx *= .8; b.z = Math.max(0, b.z - 3 * dt);
    for (const p of this.P) { if (p === S) { p.tx = s * 44; p.ty = (p.y > 0 ? 1 : -1) * 28; p.sp = .95; } else if (p.team === S.team && p.k) { p.tx = S.x - s * (1.5 + p.k % 3); p.ty = S.y + (p.k - 5) * .8; p.sp = .85; } else { p.tx = p.x + (p.hx - p.x) * .3; p.ty = p.y + (p.hy - p.y) * .3; p.sp = .3; } }
    this.moveAll(dt);
  }

  /* ---------- the dugout ---------- */
  sub(out, inn) { // out: P entry, inn: bench player
    const T = this.teams[out.team]; if (T.subs >= 5 || (out.off && out.red)) return false; const n = this.mk(inn, out.team, out.k);
    n.x = clamp(out.x, -30, 30); n.y = -W + .5; n.tx = out.x; n.ty = out.y; n.sp = .8; n.hx = out.hx; n.hy = out.hy; n.from = this.clock(); out.to = this.clock(); out.off = true; T.subs++; T.bench = T.bench.filter(p => p !== inn);
    this.P[this.P.indexOf(out)] = n; this.used.push(n);
    const b = this.ball; if (b.own === out) { b.own = null; b.tgt = null; b.pass = null; b.id = ++this.passId; } if (b.tgt === out) b.tgt = null; if (this.dead && this.dead.taker === out) { this.dead.taker = this.live(out.team).find(p => p.k) || n; }
    this.ev('sub', out.team, n, out); return true;
  }
  swap(a, b) { // two of your players change places
    const k = a.k; a.k = b.k; b.k = k; for (const p of [a, b]) if (p.pick && p.pick.atFor) p.at = p.pick.atFor(this.slot(p)[0]); this.place(false);
  }
  move(p, k) { p.k = k; if (p.pick && p.pick.atFor) p.at = p.pick.atFor(this.slot(p)[0]); this.place(false); } // fill the gap a red card left
  setTac(i, tac) { this.teams[i].tac = norm({ ...tac, m2: null }); this.teams[i].tac.m2 = null; this.place(false); }
  bestSub(T, p) { const pos = this.slot(p)[0]; let b = null, bs = -1; for (const x of T.bench) { const v = x.fitFor ? x.fitFor(pos) : 10; if (v > bs) { bs = v; b = x; } } return [b, bs]; }
  manage() {
    this.mt = (this.mt || 0) + 1; if (this.mt % 20) return;
    const m = this.min();
    for (const T of this.teams) {
      if (T.human && !this.auto) continue;
      if (T.subs < 5) {
        const hurt = this.live(T.i).find(p => p.hurt && !p.seen); if (hurt) { hurt.seen = true; const [b] = this.bestSub(T, hurt); if (b) this.sub(hurt, b); }
        else if (this.half === 2 && m > 58 && T.subs < 3 + (m > 80 ? 1 : 0) && this.r() < .12) {
          const c = this.live(T.i).filter(p => p.k).sort((a, e) => a.en - e.en)[0]; if (c && c.en < 74) { const [b, v] = this.bestSub(T, c); if (b && v > 7) this.sub(c, b); }
        }
      }
      if (!T.human && this.half === 2 && m > 68) { const d = this.score[T.i] - this.score[1 - T.i]; if (T.base == null) T.base = T.tac.ment; T.tac = { ...T.tac, ment: clamp(T.base + (d < 0 ? 1.5 : d > 0 ? -1.5 : 0), -1.5, 1.5) }; }
    }
  }
  finish() { this.auto = true; let n = 0; while (this.phase !== 'ft' && n++ < 20000) { if (this.phase === 'ht') this.second(); this.step(); } return this; }
}
const API = { Match, norm, FORMATIONS, L, W, HALF, DT };
if (typeof module !== 'undefined') module.exports = API; else root.Engine = API;
})(typeof window !== 'undefined' ? window : globalThis);
