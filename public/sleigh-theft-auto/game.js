{
const $ = s => document.querySelector(s), clamp = (v,a,b) => v < a ? a : v > b ? b : v, lerp = (a,b,k) => a + (b-a)*k, pick = a => a[Math.random()*a.length|0];
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const store = { get(k,d){ try { return localStorage.getItem("sta4-"+k) ?? d; } catch (e) { return d; } }, set(k,v){ try { localStorage.setItem("sta4-"+k, v); } catch (e) {} } };
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;

/* ---------- rules ---------- */
// Three rounds of 60 seconds. Each round is three laps: collect, bank or hold, then answer.
const CYC = 20, LAPS = 3, HEATS = 3, HEAT = CYC*LAPS, REST = 18, SLOT = HEAT+REST, CYCLES = LAPS*HEATS, LEN = SLOT*HEATS-REST; // seconds
const BANK = 8.7, ASK = 9.7, GATE = 15.7, STRIKE = 6.4, LEAD = 9, BRIEF = 16;                      // seconds into a lap
const HALF = 11, SEATS = 6, CHUNK = 72, LANEW = HALF*2/3, SPEEDS = [30,33,36];       // metres
let V = SPEEDS[0];
// h round, th seconds into it, lap within it, c question number overall, u seconds into the lap, on: racing
function clock(t){ const h = clamp(Math.floor(t/SLOT),0,HEATS-1), th = t-h*SLOT, on = th >= 0 && th < HEAT && t < LEN, lap = clamp(Math.floor(th/CYC),0,LAPS-1); return { h, th, on, lap, c: h*LAPS+lap, u: th-lap*CYC }; }
const TIERS = [[45,4],[25,3],[12,2],[0,1]], mult = p => TIERS.find(x => p >= x[0])[1], total = r => r.b + r.p;
const bankLane = c => rng(race.sd + c*31)() < .5 ? 0 : 2;
const BOTS = [["Elf Capone",7,.5,.8,[1,0,0]],["Mince Spy",4,.62,.35,[0,0,0]],["Yule Brynner",3,.45,.6,[2,0,0]],["Sleigh-Z",5,.4,.9,[0,1,0]],["Baublé",2,.68,.25,[0,2,0]],["Sprout",1,.52,.5,[1,0,1]]];
const maxStake = c => c >= CYCLES-LAPS ? 20 : 15;
const stakeAt = (c,u) => Math.round(maxStake(c) * lerp(1, 1/3, clamp((u-ASK)/(GATE-ASK),0,1)));
const lane = x => x < -LANEW/2 ? 0 : x > LANEW/2 ? 2 : 1;
const laneX = l => (l-1)*LANEW;

/* ---------- state ---------- */
const now = () => performance.timeOrigin + performance.now();
const R = {};                    // every racer in this race, by id
let phase = "lobby", race = null, me = null, myId = "me", wins = +store.get("wins",0) && 0, last = now();
let evs = [], aks = [], seen = new Set(), taken = new Set(), chunks = {}, feedN = 0, struck = -1, asked = -1, gated = -1, banked = -1, heat = 0, ended = -1, tier = 1, mug = null, combo = 0, comboT = 0, wisdom = [], grid = 0;
let myName = store.get("name",""), myCol = +store.get("col", Math.random()*COLS.length|0) % COLS.length;
const offs = {}, seenAt = {}, prev = {};
const newRacer = (id,name,col,bot) => ({ id, name, col, bot, d:0, x:0, v:0, rd:0, rx:0, tilt:0, boost:0, p:0, b:0, hb:0, fit:[0,0,0], sh:0, imm:0, slow:1, spin:0, ch:2, st:[0,0,0,0,0,0,0], at:now() });
const list = () => Object.values(R);
const alive = r => r.bot || r.id === myId || now() - r.at < 5000;
const T = () => race ? (now() - race.start)/1000 : 0;
const owns = r => r && (r.id === myId || (r.bot && host()));
const human = () => list().filter(r => !r.bot && alive(r));
function host(){ // lowest id that is racing with its tab in view runs the bots and the Grump
  if (!race) return false;
  let best = document.hidden ? null : myId;
  for (const p of Net.peers()) { const s = p.data; if (s && s.g && s.g.i === race.i && s.in && !s.hid && now() - (seenAt[p.id]||0) < 2500 && (best === null || p.id < best)) best = p.id; }
  return best === null || best === myId;
}

/* ---------- network ---------- */
const num = (v,d=0) => Number.isFinite(+v) ? +v : d, r1 = v => Math.round(v*10)/10;
const pack = r => [r1(r.d), Math.round(r.x*100)/100, r1(r.v), r.boost > 0 ? 1 : 0, r.p, r.sh ? 1 : 0, r.imm > 0 ? 1 : 0, r.b, r.hb, ...r.st.map(Math.round)];
function unpack(r, a, lag){
  if (!Array.isArray(a)) return;
  r.d = num(a[0]) ; r.x = clamp(num(a[1]),-HALF,HALF); r.v = num(a[2]); r.boost = a[3] ? .3 : 0; r.p = Math.max(0,num(a[4])|0); r.sh = a[5]; r.imm = a[6] ? .2 : 0; r.b = Math.max(0,num(a[7])|0); r.hb = Math.max(0,num(a[8])|0); r.st = r.st.map((_,i) => num(a[9+i])); r.at = now();
}
function send(){
  const t = now(); evs = evs.filter(e => t - e.t < 3500); aks = aks.filter(e => t - e.t < 3500);
  const m = { in: 1, nm: myName || "Rookie", col: myCol, w: wins, tt: alias, f: Locker.fit, n: Math.round(t), hid: document.hidden ? 1 : 0, kn: briefed ? 1 : 0 };
  if (race) {
    m.rd = ready === race.i ? ready : null; m.g = { e: race.e || 0, i: race.i, sd: race.sd, q: race.q, b: race.b, t: Math.round(race.start) };
    if (me) m.s = pack(me);
    m.ev = evs.map(e => e.e); m.ak = aks.map(e => e.e);
    if (host()) { m.b = {}; for (const r of list()) if (r.bot) m.b[r.id] = pack(r); } else m.b = null;
  }
  Net.send(m);
}
function receive(){
  const id = Net.id();
  if (id && id !== myId) { if (R[myId]) { const r = R[myId]; delete R[myId]; r.id = id; R[id] = r; } myId = id; }
  const t = now();
  for (const { id, data: s } of Net.peers()) {
    if (!s || !s.in || prev[id] === s) continue;
    prev[id] = s; seenAt[id] = t;
    const o = t - num(s.n,t); offs[id] = Math.min(offs[id] ?? 1e15, o);
    const g = s.g;
    if (g && typeof g.i === "string" && Array.isArray(g.q)) {
      const start = num(g.t) + offs[id];
      if (!race || g.i !== race.i) {
        const live = t < start + LEN*1000 - 4000, clash = race && T() < 0 && Math.abs(start - race.start) < 8000 && g.i < race.i;
        if (live && (phase !== "race" || clash) && start - t < 20000 && g.q.length >= CYCLES) {
          const found = { i: g.i.slice(0,12), sd: num(g.sd), q: g.q.slice(0,CYCLES).map(q => clamp(num(q)|0,0,FACTS.length-1)), b: clamp(num(g.b)|0,0,SEATS-1), start, adopt: t };
          if (joined() && (phase !== "lobby" || t < start + 3000)) begin(found); else open = found; // a race already under way is a choice: jump in, or play solo
        }
      } else if (race.adopt && t - race.adopt < 6000 && start < race.start - 5) race.start = start;
      if (race && g.i === race.i) {
        if (g.e && !race.e && T() < -1) { race.e = 1; race.start = start; } // everyone was ready, so the host brought the start forward
        if (!R[id]) { R[id] = newRacer(id, "", 0, false); R[id].rd = num(s.s?.[0]); }
        const r = R[id]; r.name = String(s.nm||"Rookie").slice(0,12); r.col = clamp(num(s.col)|0,0,COLS.length-1); r.fit = cleanFit(s.f); unpack(r, s.s);
        if (s.b && !host()) for (const k in s.b) if (R[k]?.bot) unpack(R[k], s.b[k]);
        for (const e of Array.isArray(s.ev) ? s.ev : []) onEvent(e);
        for (const a of Array.isArray(s.ak) ? s.ak : []) onAck(a);
      }
    }
  }
}
let chosen = store.get("col",null) !== null;
function freeColour(){ // two people who never picked a colour should not match
  if (chosen || phase !== "lobby") return; const used = Net.peers().filter(p => p.data?.in && p.id < myId).map(p => num(p.data.col)); if (!used.includes(myCol)) return;
  myCol = COLS.findIndex((_,i) => !used.includes(i) && !Net.peers().some(p => num(p.data?.col,-1) === i)); if (myCol < 0) myCol = 0; document.querySelectorAll("#cols button").forEach((x,j) => x.setAttribute("aria-pressed",j === myCol));
}
const cleanFit = f => [0,1,2].map(i => clamp(num(Array.isArray(f) ? f[i] : 0)|0,0,3));
let typed = 0, tapAt = 0, briefed = false, ready = null, briefEnd = 0; // nobody gets dragged into a race halfway through their name, or their first present
const joined = () => !booted && (phase !== "lobby" || entered && now()-typed > 4000 && !(Unwrap.open && !(Unwrap.done && now()-tapAt > 2500)));
let booted = false, alone = false, entered = !!myName, open = null; // open: a race already running that this person has not joined
const openRace = () => open && now() < open.start + LEN*1000 - 4000 ? open : null;

/* ---------- theft: attacker claims it, the victim's own device settles it, then the attacker is paid ---------- */
let evc = 0;
function claim(att, vic, rev){ const e = [myId.slice(0,6) + (evc++) + (race.i.slice(0,3)), att, vic, rev ? 1 : 0]; evs.push({ t: now(), e }); onEvent(e); }
function onEvent(e){
  if (!Array.isArray(e) || seen.has("e"+e[0])) return; seen.add("e"+e[0]);
  const v = R[e[2]]; if (!v || !owns(v) || !clock(T()).on) return;
  if (v.imm > 0 && e[1] !== "G") return;
  let amt = 0, blocked = 0;
  if (v.sh) { v.sh = 0; blocked = 1; }
  else { amt = e[1] === "G" ? v.p : Math.min(v.p,Math.ceil(v.p*(e[3] ? .8 : .5))); v.p -= amt; v.st[1] += amt; if (e[1] === "G") v.st[4]++; }
  v.imm = 5; if (!blocked) { v.spin = 1; v.slow = Math.min(v.slow,.7); }
  const a = [e[0], e[1], e[2], amt, blocked]; aks.push({ t: now(), e: a }); onAck(a);
}
function onAck(a){
  if (!Array.isArray(a) || seen.has("a"+a[0])) return; seen.add("a"+a[0]);
  const att = R[a[1]], vic = R[a[2]], n = clamp(num(a[3])|0,0,400); if (!vic) return;
  const A = a[1] === "G" ? "The Grump" : att ? att.name : "Someone", mine = vic === me, by = att && att === me;
  if (att && owns(att)) { att.p += n; att.st[0] += n; }
  if (a[4]) feed(mine ? `Your shield stopped ${A}` : `${vic.name} blocked ${A}`);
  else if (by || mine || a[1] === "G" || (att && !att.bot)) feed(n ? `${by ? "You" : A} robbed ${mine ? "you" : vic.name} of ${n}` : `${by ? "You" : A} found ${mine ? "your" : vic.name + "'s"} sack empty`);
  if (by) { if (a[4]) { say("Blocked!", vic.name + " had a shield","bad"); Sound.fx.wrong(); } else { say(n ? "Stolen! +" + n : "Empty sack", "from " + vic.name, "gold"); Sound.fx.steal(); burst(vic.rx, 1.5, vic.rd, "#ffc23d", 24); shake = .5; } }
  if (mine && !a[4] && att && n) { me.rev = { id: att.id, until: T()+14 }; }
  if (by && me.rev && me.rev.id === vic.id) me.rev = null;
  if (mine && !a[4]) { say(n ? "Robbed! −" + n : "Lucky!", n ? (att ? `by ${A}. Ram them back for revenge` : "The Grump took your whole sack") : "You had nothing to steal", a[1] === "G" ? "grump" : "bad"); a[1] === "G" ? Sound.fx.grump() : Sound.fx.robbed(); shake = 1; burst(me.x,1.5,me.d,"#e5304b",24); }
  if (a[1] === "G") { mug = { t: T(), d: me ? me.d + 30 : 0, hit: false, n: Math.max(12,Math.round(n*.6)) }; if (!mine) Sound.fx.grump(); }
}
const leader = () => { let b = null; for (const r of list()) if (alive(r) && r.p >= 12 && (!b || r.p > b.p || (r.p === b.p && r.id < b.id))) b = r; return b; }; // fattest sack
const lastOne = () => { let b = null; for (const r of list()) if (alive(r) && (!b || r.rd < b.rd)) b = r; return b; };

/* ---------- starting ---------- */
function start(){
  let old; try { old = JSON.parse(store.get("seen","[]")); } catch (e) { old = []; }
  let pool = FACTS.map((_,i) => i).filter(i => !old.includes(i)); if (pool.length < CYCLES) { old = []; pool = FACTS.map((_,i) => i); }
  const q = []; while (q.length < CYCLES) q.push(pool.splice(Math.random()*pool.length|0,1)[0]);
  const humans = 1 + Net.peers().filter(p => p.data?.in && now() - (seenAt[p.id]||0) < 8000).length;
  begin({ i: Math.random().toString(36).slice(2,9), sd: Math.random()*1e9|0, q, b: clamp(SEATS - humans,0,SEATS-1), start: now() + (briefed && Net.peers().every(p => !p.data?.in || p.data.kn || now()-(seenAt[p.id]||0) > 8000) ? LEAD : BRIEF)*1000 });
  send();
}
function begin(g){
  if (race) newAlias();
  race = g; phase = "race"; entered = true; open = null;
  for (const k in R) { dropModel(R[k]); delete R[k]; }
  me = R[myId] = newRacer(myId, myName || "Rookie", myCol, false); me.fit = Locker.fit; me.rx = me.x = 0; ready = null; briefEnd = 0; if (T() > -5) closeGift();
  for (let i = 0; i < g.b; i++) { const [n,c,skill,agg,fit] = BOTS[i], r = R["b"+i] = newRacer("b"+i, n, c, true); r.fit = fit; r.skill = skill; r.agg = agg; r.ai = { tx: 0, t: 0 }; }
  evs = []; aks = []; seen = new Set(); taken = new Set(); wisdom = []; struck = asked = gated = banked = -1; heat = 0; ended = -1; V = SPEEDS[0]; mug = null; zone = -1; combo = 0; lastBeep = 9; $("#mid").hidden = true;
  for (const k in chunks) for (const i of chunks[k]) freeItem(i); chunks = {};
  let old; try { old = JSON.parse(store.get("seen","[]")); } catch (e) { old = []; } store.set("seen", JSON.stringify([...old,...g.q].slice(-31)));
  $("#feed").textContent = ""; $("#say").textContent = ""; $("#q").hidden = true; document.body.classList.remove("asking");
  if (T() > 0) { const ds = Net.peers().map(p => p.data?.g?.i === g.i ? p.data.s : null).filter(Array.isArray); const k = clock(T()); heat = k.h; V = SPEEDS[heat]; ended = k.h-1; me.d = ds.length ? Math.min(...ds.map(s => num(s[0]))) : Math.max(0,k.th)*V; me.b = ds.length ? Math.min(...ds.map(s => num(s[7])))>>1 : 0; for (const r of list()) if (r.bot) r.d = r.rd = me.d; }
  show(); if (T() < -6 && Locker.gifts) openGift(); brief();
}
const question = c => { const [q,a,f] = FACTS[race.q[c]], r = rng(race.sd + c*97), o = [0,1,2]; for (let i = 2; i > 0; i--) { const j = r()*(i+1)|0; [o[i],o[j]] = [o[j],o[i]]; } return { q, a: o.map(i => a[i]), ok: o.indexOf(0), f }; };

/* ---------- track: the same seed gives everyone the same street ---------- */
const pool = {};
function freeItem(i){ if (i.m) { i.m.visible = false; (pool[i.mk] ||= []).push(i.m); i.m = null; } }
function itemMesh(k){ const f = (pool[k] ||= []).pop(); if (f) { f.visible = true; f.scale.setScalar(1); f.rotation.set(0,0,0); return f; } const g = k[0] === "g" ? GIFTS[+k[1]] : k[0] === "c" ? CRACKER : OBST[+k[1]]; const m = mesh(g); scene.add(m); return m; }
function makeChunk(k, t){
  const r = rng(race.sd ^ (k+heat*500)*7919), out = [], d0 = k*CHUNK, eta = d => t + (d - me.d)/V;
  const at = d => { const e = eta(d); return { u: e - Math.floor(e/CYC)*CYC, e }; };
  const lines = 2;
  const L = []; for (let j = 0; j < lines; j++) { const a = (r()*2-1)*(HALF-1.5), b = clamp(a + (r()*2-1)*8,-HALF+1,HALF-1); L.push([a,b]); }
  const add = (d,o) => { const w = at(d); if (w.e < 2 || w.e > HEAT-.5) return; if (o.k === "o" ? (w.u > BANK-1.2 && w.u < GATE+1.5) : (w.u > GATE-3 && w.u < GATE+1.2)) return; out.push({ ...o, d, id: k+":"+out.length }); };
  for (const [a,b] of L) for (let i = 0; i < 5; i++) add(d0 + 6 + i*8, { k: "g", x: lerp(a,b,i/4), mk: "g" + (r()*4|0) });
  const n = 2 + (heat > 0) + (heat > 1), clear = (x,d) => L.every(([a,b]) => Math.abs(x - lerp(a,b,clamp((d-d0-6)/32,0,1))) > 3) && !out.some(o => o.k === "o" && Math.abs(o.d-d) < 9 && Math.abs(o.x-x) < 6);
  for (let i = 0; i < n; i++) { const d = d0 + 8 + r()*58; let x = 0, tries = 0; do x = (r()*2-1)*(HALF-1); while (tries++ < 14 && !clear(x,d));
    add(d, { k: "o", x, mk: "o" + (heat*1 + (r() < .4 ? 1 : 0))%4, mv: heat > 1 && r() < .4 ? 2.4 : 0, ph: r()*6 });
    if (r() < .4) add(d, { k: "g", x: clamp(x + (x > 0 ? -1 : 1)*2.9,-HALF+1,HALF-1), mk: "g4", v: 5 }); }        // gold presents sit right beside trouble
  if (r() < (heat === 1 ? .6 : .32)) add(d0 + 54, { k: "c", x: (r()*2-1)*(HALF-1.5), mk: "c" });
  return out;
}
function track(t, dt){
  const a = Math.floor((me.d-14)/CHUNK), b = Math.floor((me.d+190)/CHUNK);
  for (const k in chunks) if (+k < a || +k > b) { chunks[k].forEach(freeItem); delete chunks[k]; }
  for (let k = Math.max(0,a); k <= b; k++) chunks[k] ||= makeChunk(k, t);
  const u = ((t%CYC)+CYC)%CYC, calmGate = t > 0 && u > GATE-2 && u < GATE+.8;
  for (const k in chunks) for (const i of chunks[k]) {
    if (i.gone) continue;
    const x = i.x + (i.mv ? Math.sin(t*1.6+i.ph)*i.mv : 0), dz = i.d - me.d;
    if (dz < -12) { freeItem(i); i.gone = 1; continue; }
    const m = i.m ||= itemMesh(i.mk);
    if (i.pull) { i.pull += dt*5; i.x = lerp(i.x,me.x,i.pull*.3); i.d = lerp(i.d,me.d+.5,i.pull*.3); }
    m.position.set(x, i.k === "o" ? 0 : i.k === "c" ? 1.2+Math.sin(t*4+i.d)*.2 : .35+Math.sin(t*5+i.d*.4)*.16, -(i.d-camD));
    if (i.k !== "o") m.rotation.y = t*2.2 + i.d; else if (i.mv) m.rotation.z = Math.sin(t*3+i.ph)*.1;
    if (t < 0 || t > HEAT || calmGate) continue;
    const dx = Math.abs(x - me.x);
    if (i.k === "o") { if (Math.abs(dz) < 1.7 && dx < 1.95) { i.gone = 1; freeItem(i); smash(x,i.d); } }
    else if (me.mag > 0 && i.k === "g" && dz < 14 && dz > -2 && dx < 14 && !i.pull) i.pull = .3;
    else if (Math.abs(dz) < 1.9 && dx < 1.75) { i.gone = 1; freeItem(i); i.k === "g" ? grab(i) : cracker(i); }
  }
}
function grab(i){ me.p += i.v || 1; if (i.v) { say("+5","","gold",600); Sound.fx.cracker(); burst(i.x,1.2,i.d,"#ffd75e",20); } if (now() - comboT > 900) combo = 0; comboT = now(); combo++; Sound.fx.pick(combo); burst(i.x,1,i.d,"#ffe49a",5); bump(); }
function smash(x,d){
  if (me.boost > 0) { burst(x,1.6,d,"#ffffff",26); Sound.fx.crash(); shake = .5; me.p += 1; feed("Smashed through it! +1"); return; }
  const n = Math.ceil(me.p*.2); me.p -= n; me.st[6]++; me.slow = .3; shake = 1; combo = 0; Sound.fx.crash(); burst(x,1.6,d,"#ffffff",26); if (n) say("−"+n,"Spilt a fifth of your sack","bad",900);
}
function cracker(i){
  burst(i.x,1.4,i.d,"#ffc23d",26); Sound.fx.cracker();
  const k = Math.random();
  if (k < .3) { me.mag = 7; say("Magnet!","Presents come to you","gold",1100); }
  else if (k < .55) { me.sh = 1; say("Shield!","Blocks the next robbery","gold",1100); }
  else if (k < .8) { me.ch = 3; me.boost = 1.6; Sound.fx.boost(); say("Turbo!","Boosts refilled","gold",1100); }
  else { const n = Math.max(8,Math.ceil(me.p/2)); me.p += n; say("Jackpot! +"+n,"","gold",1200); }
}

/* ---------- driving ---------- */
const keys = {}; let shake = 0, camD = 0;
function boost(){ if (phase !== "race" || !me || !clock(T()).on || me.boost > .3) return; if (me.ch < 1) { Sound.fx.beep(); return; } me.ch--; me.boost = 1.4; Sound.fx.boost(); }
function drive(r, dt, t){
  const g = list().filter(alive), mean = g.reduce((s,o) => s + (owns(o) ? o.d : o.rd),0)/g.length;
  r.boost = Math.max(0,r.boost-dt); r.imm = Math.max(0,r.imm-dt); r.spin = Math.max(0,r.spin-dt*1.5); r.slow = Math.min(1,r.slow+dt*.55); r.ch = Math.min(3,r.ch+dt/8);
  const want = V*(1 + clamp((mean-r.d)/220,-.13,.24))*(r.boost > 0 ? 1.75 : 1)*r.slow; r.v = lerp(r.v,want,Math.min(1,dt*(r.boost > 0 ? 9 : 3.5)));
  const od = r.d; r.d += r.v*dt; r.rd = r.d; r.x = clamp(r.x,-HALF+.4,HALF-.4);
  if (r.boost > 0) ram(r, od, t);
}
function ram(r, od, t){
  const u = clock(t).u; if (u > GATE-2.5 && u < GATE+1) return;
  for (const o of list()) {
    if (o === r || !alive(o) || o.imm > 0 || o.p < 1) continue;
    const od2 = owns(o) ? o.d : o.rd, ox = owns(o) ? o.x : o.rx, a = od2 - r.d;
    if (a < 3 && a > -1.6 && od2 - od > -1.2 && Math.abs(ox-r.x) < 2 && !((r.hit ||= {})[o.id] > now())) { r.hit[o.id] = now()+3200; r.boost = Math.min(r.boost,.15); r.v *= .85; o.imm = Math.max(o.imm,owns(o) ? 0 : 1); claim(r.id,o.id,r === me && me.rev && me.rev.id === o.id && T() < me.rev.until); return; }
  }
}
function brain(r, dt, t){ // bots
  const a = r.ai, { c, u, th } = clock(t); a.t -= dt;
  if (u > BANK-3.5 && u < BANK+.3) { if (a.bc !== c) { a.bc = c; a.bk = r.p > 5 && Math.random() < (r.p >= 25 ? .92 : r.p >= 12 ? .7 : .35); } if (a.bk) { a.prey = null; const dx = clamp((laneX(bankLane(c))-r.x)*3,-14,14); r.x += dx*dt; r.tilt = dx/16; return; } }
  if (u > ASK && u < GATE) { if (a.c !== c) { a.c = c; const q = question(c); a.go = ASK + .8 + Math.random()*4.5; a.l = Math.random() < r.skill ? q.ok : Math.random()*3|0; } if (u > a.go) { a.tx = laneX(a.l) + Math.sin(r.skill*40)*2.2; if (lane(r.x) === a.l && !a.in) a.in = u; } }
  else { a.in = 0;
    if (a.t <= 0) { a.t = .7 + Math.random()*1.3; a.tx = (Math.random()*2-1)*(HALF-1); a.prey = null;
      if (th > 7 && r.ch >= 1 && Math.random() < r.agg*.2) { const c2 = list().filter(o => o !== r && alive(o) && o.imm <= 0 && o.p > 7 && o.rd-r.d > 4 && o.rd-r.d < 24).sort((p,q) => q.p-p.p)[0]; if (c2) { a.prey = c2; a.t = 1.6; r.ch--; r.boost = 1.4; } }
      else if (r === lastOne() && r.ch >= 1 && Math.random() < .3) { r.ch--; r.boost = 1.4; } }
    if (a.prey) a.tx = owns(a.prey) ? a.prey.x : a.prey.rx;
    const best = Math.max(0,...human().map(total)), k = clamp(1 + (best - total(r))/250,.7,1.9);
    if (th > 2) { a.acc = (a.acc||0) + dt*(1.25+r.skill*.6)*k; if (a.acc > 1) { a.acc--; r.p++; } if (Math.random() < dt/34) { r.p -= Math.ceil(r.p*.2); r.slow = .35; } }
  }
  const dx = clamp((a.tx-r.x)*3,-14,14); r.x += dx*dt; r.tilt = dx/16;
}
function cash(r){ const n = r.p*mult(r.p)*(heat === HEATS-1 ? 2 : 1); r.b += n; r.hb += n; r.p = 0; return n; }
function settle(r, c){ // the gate
  const q = question(c), l = lane(r.x), mine = r === me, s = mine ? stake.v : stakeAt(c, r.ai.in || GATE-2);
  const spent = mine ? stake.u - ASK : (r.ai.in || GATE-2) - ASK;
  if (l === q.ok) { r.p += s; r.st[2]++; r.st[5] += spent*10; r.ch = 3; r.boost = Math.max(r.boost,.8); }
  else { const n = r.lost = Math.ceil(r.p/2); r.p -= n; r.st[3]++; r.slow = .35; }
  if (!mine) return;
  wisdom.push([l === q.ok, q]);
  if (l === q.ok) { say("Right! +"+s, spent < .4 ? "Bold. You never even moved" : `Committed after ${spent.toFixed(1)} seconds`, "good",1700); Sound.fx.right(); burst(me.x,2,me.d,"#ffc23d",40); burst(me.x,2,me.d,"#ffffff",30); }
  else { say(me.lost ? "Wrong! −"+me.lost : "Wrong!", me.lost ? "Half your sack is gone" : s > 11 ? "Fast, confident and wrong" : "", "bad",1700); Sound.fx.wrong(); burst(me.x,2,me.d,"#3b4657",40); shake = 1; }
}
let stake = { v: 0, u: 0, l: -1 }, lastBeep = 9;

function sim(dt){
  const t = T(), k = clock(t), { h: H, c, u, lap, th } = k, wait = t < 0 ? t : !k.on && t < LEN ? th-SLOT : 0;
  if (H > heat) nextHeat(H);
  if (t > 0 && !k.on && ended < H) endHeat(H);
  if (wait < -4 && t > 0) { track(th,dt); if (!gifted && th > HEAT+4.5 && wait < -6 && Locker.gifts) { gifted = true; openGift(); } return; }
  if (wait < 0 && t > 0) nextHeat(H+1);
  if (wait < 0) { const o = list().sort((a,b) => a.id < b.id ? -1 : 1); o.forEach((r,i) => { r.x = r.rx = (i-(o.length-1)/2)*3.4; r.d = r.rd = i%2 ? 5 : 0; r.v = 0; }); const n = Math.ceil(-wait); if (n < lastBeep && n <= 3) { lastBeep = n; say(String(n),"","gold",800); Sound.fx.beep(); } return; }
  if (lastBeep) { if (lastBeep < 9 || t < 1) { say("Go!",heat === 2 ? "Final round. Everything you bank counts double" : heat ? "Faster, with more crackers" : "Fill your sack, then bank it","good",2200); Sound.fx.beep(1); } lastBeep = 0; }
  if (k.on) {
    const h = host(), ax = (keys.r?1:0)-(keys.l?1:0); me.vx = lerp(me.vx||0, ax*20, Math.min(1,dt*10));
    const bx = me.x; me.x = clamp(me.x + me.vx*dt + drag, -HALF+.4, HALF-.4); drag = 0; me.mag = Math.max(0,(me.mag||0)-dt);
    me.tilt = lerp(me.tilt, clamp((me.x-bx)/Math.max(dt,.001)/14,-1,1), Math.min(1,dt*10)); me.rx = me.x;
    drive(me, dt, t); if (me.rev && t > me.rev.until) me.rev = null;
    const m2 = mult(me.p); if (m2 > tier) { say("×"+m2,"Sack multiplier. Now bank it","gold",1100); Sound.fx.tier(m2); } tier = m2;
    for (const r of list()) if (r.bot) { if (h) { brain(r,dt,t); drive(r,dt,t); r.rx = r.x; } }
    for (const r of list()) if (!owns(r)) { const age = Math.min(.6,(now()-r.at)/1000), g = r.d + r.v*age; const ox = r.rx; if (Math.abs(g-r.rd) > 60) r.rd = g; r.rd += r.v*dt; r.rd = lerp(r.rd,g,Math.min(1,dt*6)); r.rx = lerp(r.rx,r.x,Math.min(1,dt*9)); r.tilt = clamp((r.rx-ox)/Math.max(dt,.001)/12,-1,1); r.boost = Math.max(0,r.boost-dt*.5); r.imm = Math.max(0,r.imm-dt); }
    // the bank: one lane, one moment
    if (u >= BANK && u < ASK && banked !== c) { banked = c; const l = bankLane(c); for (const r of list()) if (owns(r) && lane(r.x) === l && r.p > 0) { const p = r.p, x = mult(p), n = cash(r); if (r === me) { say("Banked "+n, `${p} presents${x > 1 ? " ×"+x : ""}${heat === 2 ? " ×2" : ""}. Safe for good`,"good",1800); Sound.fx.bank(); burst(me.x,2,me.d,"#ffd75e",70); tier = 1; bump(); } } }
    // question
    if (u >= ASK && u < GATE) {
      if (asked !== c) { asked = c; stake = { v: stakeAt(c,u), u, l: lane(me.x) }; ask(c); }
      const l = lane(me.x); if (l !== stake.l) { stake = { v: stakeAt(c,u), u, l }; Sound.fx.lane(); }
    }
    if (asked >= 0 && asked !== c && gated !== asked) { gated = asked; $("#q").hidden = true; document.body.classList.remove("asking"); setZone(); } // this device slept through a gate
    if (u >= GATE && gated !== c && asked === c) { gated = c; settle(me,c); if (h) for (const r of list()) if (r.bot) settle(r,c); reveal(c); setZone(); }
    // the Grump hunts on every lap after a round's first
    if (lap && h && u > STRIKE && struck !== c) { struck = c; if (u < STRIKE+2) { const v = lastOne(); if (v) claim("G", v.id); } }
    if (mug) { const m = t - mug.t; mug.d = Math.max(mug.d + V*1.06*dt, me.d - 30); mug.x = Math.sin(m*1.5)*6; if (m > 8) mug = null; else if (!mug.hit && m > .8 && me.boost > 0 && Math.abs(mug.d-me.d) < 3.2 && Math.abs(mug.x-me.x) < 2.4) { mug.hit = true; me.p += mug.n; say("You mugged the Grump! +"+mug.n,"","grump"); Sound.fx.steal(); burst(mug.x,3,mug.d,"#b6e34a",40);  mug.t = t - 7.4; } }
    track(th,dt);
  } else if (t >= LEN && phase === "race") finish();
}
function nextHeat(h){ // everyone lines up again
  closeGift(true); if (me) me.fit = Locker.fit; if (h === heat) return; heat = h; V = SPEEDS[h]; for (const k in chunks) chunks[k].forEach(freeItem); chunks = {}; mug = null; tier = 1; lastBeep = 9;
  for (const r of list()) if (owns(r)) { Object.assign(r,{ d: 0, rd: 0, v: 0, p: 0, hb: 0, sh: 0, boost: 0, ch: 2, slow: 1, spin: 0, imm: 0, mag: 0 }); if (r.ai) r.ai.t = 0; }
  me.rev = null; $("#q").hidden = true; document.body.classList.remove("asking"); $("#mid").hidden = true; setZone();
}
function endHeat(h){ // whatever is still in the sack gets banked at the line
  ended = h; let n = 0; for (const r of list()) if (owns(r)) { const v = cash(r); if (r === me) n = v; r.boost = 0; } mug = null; $("#q").hidden = true; document.body.classList.remove("asking"); $("#say").textContent = "";
  Sound.fx.bank(); Locker.award(); gifted = false; if (h < HEATS-1) { $("#mid").hidden = false; middle(); setTimeout(middle,900); setTimeout(middle,2200); }
}
function middle(){
  const o = rank(), i = o.indexOf(me), m = heat, up = o[i-1], dn = o[i+1];
  $("#mid h2").textContent = m === HEATS-2 ? "Final round next" : "Round 2 next";
  $("#mid p").textContent = (m === HEATS-2 ? "Everything you bank counts double. " : "") + (up ? `You need ${total(up)-total(me)+1} to pass ${up.name}.` : dn ? `You lead ${dn.name} by ${total(me)-total(dn)}. Watch your back.` : "");
  $("#mid ol").replaceChildren(...o.map(r => { const li = document.createElement("li"), n = document.createElement("span"), g = document.createElement("em"), b = document.createElement("b"); li.className = r === me ? "you" : ""; n.textContent = r.name; g.textContent = "+"+r.hb; b.textContent = total(r); li.append(dot(r.col),n,g,b); return li; }));
}
let evShown = -1, gifted = false;

/* ---------- finish ---------- */
function finish(){
  phase = "results"; Sound.music(false); Sound.fx.win(); $("#won").textContent = "Time!"; $("#back").textContent = alone ? "Back to the others" : "Change name or colour"; show(); results(); 
  setTimeout(() => { results(); const w = rank()[0]; if (w === me && phase === "results") { wins++; } }, 1800); setTimeout(results, 3500); badges();
  const g = race; setTimeout(() => { if (phase === "results" && race === g && $("#shed").hidden && Locker.gifts) openGift(); }, 5500);
}
const rank = () => list().filter(r => r.bot || r.id === myId || now()-r.at < 60000).sort((a,b) => total(b)-total(a) || (a.id < b.id ? -1 : 1));
const TITLES = ["Mince Pie Pilferer","Bauble Burglar","Stocking Snatcher","Tinsel Bandit","Reindeer Rustler","Chimney Kingpin","The Sleighfather","Sprout Smuggler","Cracker Crook","Eggnog Outlaw","Gravy Gangster","Pudding Pirate","Turkey Thief","Wreath Wrangler","Carol Criminal","Snowball Slinger","Holly Hustler","Fairy Light Fingers","Pigs in Blankets Baron","Mistletoe Menace","Advent Avenger","Gingerbread Gangster","Selection Box Swindler","Brandy Butter Bandit"];
let alias = Math.random()*TITLES.length|0; // pure luck, never a rank. A new one for each race, and no two people in the lobby match
function newAlias(){ const used = Net.peers().filter(p => p.data?.in).map(p => num(p.data.tt,-1)).concat(alias), free = TITLES.map((_,i) => i).filter(i => !used.includes(i)); alias = pick(free.length ? free : [0]); }
function freeAlias(){ if (Net.peers().some(p => p.data?.in && p.id < myId && num(p.data.tt,-1) === alias)) newAlias(); }
function results(){
  if (phase !== "results" || !me) return;
  const o = rank(), w = o[0]; $("#won").textContent = w === me ? "You pulled it off" : w.name + " got away with it";
  const best = +store.get("best",0), pts = total(me); if (pts > best) store.set("best",pts);
  if (!race.paid) race.paid = { was: +store.get("loot",0), best }; const loot = race.paid.was + pts; store.set("loot",loot);
  $("#life h3").textContent = TITLES[alias]; $("#life p").textContent = `${loot} presents in your career so far. You get a new alias next race.`;
  const mi = o.indexOf(me); $("#close").textContent = mi ? `${total(o[mi-1])-pts} short of ${o[mi-1].name}` : o[1] ? `${pts-total(o[1])} clear of ${o[1].name}` : "";
  $("#rows").replaceChildren(...o.map((r,i) => { const li = document.createElement("li"); li.className = r === me ? "you" : ""; const n = document.createElement("b"); n.textContent = i+1; const d = dot(r.col), m = document.createElement("div"), s = document.createElement("small"), p = document.createElement("b"); m.textContent = r.name; const tot = r.st[2]+r.st[3]; s.textContent = `Stole ${r.st[0]}, robbed of ${r.st[1]}, ${r.st[2]} of ${tot} right` + (r === me && race.paid.best && total(r) > race.paid.best ? ". New personal best!" : ""); m.append(s); p.textContent = total(r); li.append(n,d,m,p); return li; }));
  const top = (f,min) => { const b = o.filter(r => f(r) >= min).sort((a,b) => f(b)-f(a))[0]; return b; }, aw = [];
  let b;
  if (b = top(r => r.st[2] >= 3 ? 20 - r.st[5]/10/r.st[2] : 0, .1)) aw.push(["Fastest thinker", `${b.name}, right in ${(b.st[5]/10/b.st[2]).toFixed(1)} seconds on average`]);
  if (b = top(r => r.st[0], 1)) aw.push(["Master thief", `${b.name}, ${b.st[0]} presents stolen`]);
  if (b = top(r => r.st[1], 1)) aw.push(["Most robbed", `${b.name}, ${b.st[1]} presents lost`]);
  if (b = top(r => r.st[4], 1)) aw.push(["Grump's favourite", `${b.name}, caught ${b.st[4] > 1 ? b.st[4] + " times" : "once"}`]);
  $("#awards").replaceChildren(...aw.map(([a,c]) => { const d = document.createElement("div"), t = document.createElement("dt"), e = document.createElement("dd"); t.textContent = a; e.textContent = c; d.append(t,e); return d; }));
  $("#wis").replaceChildren(...wisdom.map(([ok,q]) => { const li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span"); li.className = ok ? "ok" : ""; b.textContent = `${q.q} ${q.a[q.ok]}. `; s.textContent = q.f; li.append(b,s); return li; }));
}

/* ---------- scene ---------- */
const ren = new THREE.WebGLRenderer({ canvas: $("#c"), antialias: true, powerPreference: "high-performance" }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62,1,.1,260);
ren.setPixelRatio(Math.min(devicePixelRatio,1.75));
const hemi = new THREE.HemisphereLight("#dcecff","#54709c",.85), sun = new THREE.DirectionalLight("#ffe8c4",.65); sun.position.set(-6,10,7); scene.add(hemi,sun);
scene.fog = new THREE.Fog("#2b5a8c",50,185);
const ZONES = [{ n: "High Street", sky: ["#0a1f47","#2f6aa6","#f2a66b"], fog: "#6f93bb", road: "#a9c6e6", side: "#dbe9f8" }, { n: "Whispering Pines", sky: ["#04202e","#0d5a5c","#7fe0b0"], fog: "#3f8a86", road: "#93c4c4", side: "#cfeae4" }, { n: "Candy Cane Lane", sky: ["#3a1250","#b03a7a","#ffc1a1"], fog: "#c47a9b", road: "#e9afc6", side: "#fbdde6" }, { n: "Midnight", sky: ["#05081d","#1b2a68","#5b6fd0"], fog: "#3a4a94", road: "#8496d2", side: "#b4c1ec" }];
function skyTex(z){
  const c = document.createElement("canvas"); c.width = 1024; c.height = 1024; const g = c.getContext("2d"), l = g.createLinearGradient(0,0,0,620); z.sky.forEach((s,i) => l.addColorStop([0,.6,1][i],s)); g.fillStyle = l; g.fillRect(0,0,1024,1024);
  const r = rng(5); for (let i = 0; i < 240; i++) { g.globalAlpha = r()*.9; g.fillStyle = "#fff"; const y = r()*430, s = r()*2.2+.6; g.beginPath(); g.arc(r()*1024,y,s,0,7); g.fill(); }
  g.globalAlpha = .16; for (let k = 0; k < 3; k++) { g.fillStyle = z.sky[2]; g.beginPath(); g.moveTo(0,200+k*50); for (let x = 0; x <= 1024; x += 16) g.lineTo(x,150+k*55+Math.sin(x*.008+k*2)*60); for (let x = 1024; x >= 0; x -= 16) g.lineTo(x,240+k*55+Math.sin(x*.009+k*2)*50); g.fill(); }
  g.globalAlpha = 1; g.fillStyle = "#fff8e2"; g.shadowColor = "#fff2c4"; g.shadowBlur = 60; g.beginPath(); g.arc(745,170,56,0,7); g.fill(); g.shadowBlur = 0; g.fillStyle = "#e9dfc1"; for (const [x,y,s] of [[725,155,13],[765,190,9],[758,148,6]]) { g.beginPath(); g.arc(x,y,s,0,7); g.fill(); }
  g.fillStyle = z.fog; g.globalAlpha = .55; g.beginPath(); g.moveTo(0,640); for (let x = 0; x <= 1024; x += 8) g.lineTo(x,470+Math.sin(x*.012)*40+Math.sin(x*.031)*18); g.lineTo(1024,1024); g.lineTo(0,1024); g.fill(); g.globalAlpha = 1; g.fillRect(0,600,1024,424);
  const t = new THREE.CanvasTexture(c); return t;
}
ZONES.forEach(z => z.tex = skyTex(z));
function roadTex(z){ const c = document.createElement("canvas"); c.width = 512; c.height = 512; const g = c.getContext("2d"); g.fillStyle = z.side; g.fillRect(0,0,512,512); const w = 512*(HALF+1)*2/110, x0 = 256-w/2; g.fillStyle = z.road; g.fillRect(x0,0,w,512); const r = rng(3); g.fillStyle = "#ffffff"; g.globalAlpha = .55; for (let i = 0; i < 26; i++) g.fillRect(x0+r()*w,r()*512,1.5,40+r()*90); g.globalAlpha = .18; g.fillStyle = "#3f618c"; for (let i = 0; i < 9; i++) g.fillRect(x0+6+r()*(w-12),0,1.4,512); g.globalAlpha = 1; g.fillStyle = "#e5304b"; for (let y = 0; y < 512; y += 64) { g.fillRect(x0-3,y,3,32); g.fillRect(x0+w,y,3,32); } const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.repeat.set(1,8); t.anisotropy = 8; return t; }
ZONES.forEach(z => z.rt = roadTex(z));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(110,240,1,80), bendable(new THREE.MeshBasicMaterial({ map: ZONES[0].rt }))); ground.rotation.x = -Math.PI/2; ground.position.z = -100; ground.frustumCulled = false; scene.add(ground);
let zone = -1;
function setZone(z = race ? [0,1+race.sd%2,3][heat] : 0){ if (z === zone) return; const first = zone < 0; zone = z; const Z = ZONES[z]; scene.background = Z.tex; scene.fog.color.set(Z.fog); ground.material.map = Z.rt; ground.material.needsUpdate = true; for (const s of scenery) s.dress(); Sound.music(phase === "race", [0,1,0,2][z], [1,1.1,1.22][heat]); }

// roadside
const scenery = [], SPACE = 13, ROWS = 15;
const DRESS = [ [["h",0],["l"],["h",1],["t",0],["h",2],["l"],["h",3],["x"]], [["t",0],["t",1],["t",0],["x"],["t",1],["l"],["t",0],["t",1]], [["k"],["x"],["k"],["h",0],["k"],["t",1],["k"],["h",2]], [["h",3],["h",1],["l"],["h",3],["x"],["h",3],["h",2],["l"]] ];
for (let i = 0; i < ROWS; i++) for (const s of [-1,1]) {
  const g = new THREE.Group(); scene.add(g);
  scenery.push({ g, i, s, n: 0, set: null, dress(){ this.set = null; } });
}
function dressSlot(o, n){
  const k = DRESS[Math.max(0,zone)][((n*3 + (o.s > 0 ? 2 : 0)) % 8 + 8) % 8], key = k.join(""); if (o.set === key) return; o.set = key; o.g.clear();
  const add = (a,m) => o.g.add(mesh(a,m)); let x = 15;
  if (k[0] === "h") { add(HOUSES[k[1]][0]); add(HOUSES[k[1]][1],GLOW); x = 17.5; } else if (k[0] === "t") { add(TREES[k[1]]); x = 15.5; } else if (k[0] === "l") { add(LAMP[0]); add(LAMP[1],GLOW); x = 13.2; } else if (k[0] === "x") { add(LIGHTTREE); x = 15.5; } else { add(CANE); x = 13.4; o.g.scale.x = o.s > 0 ? -1 : 1; }
  if (k[0] !== "k") o.g.scale.x = 1; o.x = x;
}
const strings = [0,1,2].map(() => { const g = new THREE.Group(); g.add(mesh(WIRE),mesh(BULBS,GLOW)); g.scale.set(1.36,1.15,1); scene.add(g); return g; });
function roadside(d){
  const span = ROWS*SPACE;
  for (const o of scenery) { const base = Math.floor((d-16-o.i*SPACE)/span)+1, wd = base*span + o.i*SPACE, n = base*ROWS+o.i; dressSlot(o,n); o.g.position.set(o.s*o.x,0,-(wd-camD)); }
  strings.forEach((g,i) => { const sp = 195, b = Math.floor((d-14-i*65)/sp)+1; g.position.z = -(b*sp+i*65+30-camD); });
  ground.material.map.offset.y = (camD/30)%1; 
}

// gates
const gates = [0,1,2,3].map(i => { const g = new THREE.Group(), col = ["#e5304b","#ffc23d","#35b6ff","#2fae62"][i], w = LANEW; const st = Array.from({length:6},(_,k) => [-1,1].map(s => [cyl(.28,.28,.95,8), k%2 ? "#ffffff" : col, [s*(w/2-.3),.47+k*.95,0]])).flat(); g.add(mesh(merge([...st,[box(w,.35,.5),col,[0,5.75,0]],[box(w,.3,.6),"#ffffff",[0,8.15,0]],...[-1,1].map(s => [ball(.42,8),"#ffd75e",[s*(w/2-.3),8.5,0]])]))); const c = document.createElement("canvas"); c.width = 512; c.height = 256; const tx = new THREE.CanvasTexture(c), p = new THREE.Mesh(new THREE.PlaneGeometry(w-.1,2.2), bendable(new THREE.MeshBasicMaterial({ map: tx, fog: false }))); p.position.set(0,6.95,.3); p.frustumCulled = false; const v = new THREE.Mesh(new THREE.PlaneGeometry(w-.7,5.4), bendable(new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: .3, depthWrite: false, side: 2 }))); v.position.y = 2.7; v.frustumCulled = false; g.add(p,v); g.position.x = laneX(i); g.visible = false; scene.add(g); return { g, c, tx, col, v }; });
function paintGate(i, text){ const { c, tx, col } = gates[i], g = c.getContext("2d"); g.fillStyle = col; g.fillRect(0,0,512,256); g.fillStyle = i === 0 || i === 3 ? "#fff" : "#0c1c33"; g.textAlign = "center"; g.textBaseline = "middle"; const words = text.split(" "); let s = 86, lines; do { g.font = `800 ${s}px Rubik,"Trebuchet MS",sans-serif`; lines = [""]; for (const w of words) { const l = lines[lines.length-1], n = l ? l+" "+w : w; if (g.measureText(n).width > 480 && l) lines.push(w); else lines[lines.length-1] = n; } s -= 6; } while (s > 30 && (lines.length*s*1.1 > 236 || lines.some(l => g.measureText(l).width > 484))); lines.forEach((l,k) => g.fillText(l,256,134+(k-(lines.length-1)/2)*(s+6)*1.05)); tx.needsUpdate = true; }

paintGate(3,"BANK"); document.fonts?.ready.then(() => paintGate(3,"BANK"));

// snow and sparks
const mkPts = (n,size) => { const g = new THREE.BufferGeometry(), p = new Float32Array(n*3); g.setAttribute("position",new THREE.BufferAttribute(p,3)); return [g,p]; };
const disc = (() => { const c = document.createElement("canvas"); c.width = c.height = 32; const g = c.getContext("2d"), l = g.createRadialGradient(16,16,2,16,16,15); l.addColorStop(0,"#fff"); l.addColorStop(1,"#fff0"); g.fillStyle = l; g.fillRect(0,0,32,32); return new THREE.CanvasTexture(c); })();
const NS = 420, [sg,sp] = mkPts(NS), snow = new THREE.Points(sg,new THREE.PointsMaterial({ size: .32, map: disc, transparent: true, depthWrite: false, fog: false })); snow.frustumCulled = false; scene.add(snow); for (let i = 0; i < NS; i++) { sp[i*3] = (Math.random()-.5)*50; sp[i*3+1] = Math.random()*22; sp[i*3+2] = -Math.random()*70+8; }
const NF = 260, [fg,fp] = mkPts(NF), fc = new Float32Array(NF*3), fv = Array.from({length:NF},() => ({ l: 0 })); fg.setAttribute("color",new THREE.BufferAttribute(fc,3)); const spark = new THREE.Points(fg,new THREE.PointsMaterial({ size: .55, map: disc, transparent: true, vertexColors: true, depthWrite: false, fog: false })); spark.frustumCulled = false; scene.add(spark); let fi = 0; const tc = new THREE.Color();
function burst(x,y,d,col,n){ tc.set(col); for (let i = 0; i < n; i++) { const k = fi++%NF, f = fv[k]; f.l = .5+Math.random()*.5; f.x = x; f.y = y; f.d = d; f.vx = (Math.random()-.5)*14; f.vy = Math.random()*11; f.vd = V*.8+(Math.random()-.5)*14; fc[k*3] = tc.r; fc[k*3+1] = tc.g; fc[k*3+2] = tc.b; } fg.attributes.color.needsUpdate = true; }
function particles(dt, v){
  for (let i = 0; i < NS; i++) { const k = i*3; sp[k+1] -= dt*(3+i%4); sp[k] += Math.sin(i+sp[k+1])*dt; sp[k+2] += v*dt*.8; if (sp[k+2] > 10) sp[k+2] -= 78; if (sp[k+1] < 0) sp[k+1] += 22; } sg.attributes.position.needsUpdate = true; snow.position.x = cam.position.x;
  for (let i = 0; i < NF; i++) { const f = fv[i], k = i*3; if (f.l > 0) { f.l -= dt; f.vy -= 22*dt; f.x += f.vx*dt; f.y += f.vy*dt; f.d += f.vd*dt*(phase === "race" ? 1 : 0); fp[k] = f.x; fp[k+1] = f.y; fp[k+2] = -(f.d-camD); } else fp[k+1] = -99; } fg.attributes.position.needsUpdate = true;
}

// sleighs
const tagBox = $("#tags"), shadowMat = bendable(new THREE.MeshBasicMaterial({ color: "#17305a", transparent: true, opacity: .28, depthWrite: false })), shadowGeo = new THREE.CircleGeometry(1,16).rotateX(-Math.PI/2);
function model(r){
  const key = r.col+":"+r.fit.join(""); if (r.m && r.mc === key) return r.m; dropModel(r); r.mc = key;
  const g = new THREE.Group(), body = new THREE.Group(); body.add(rideMesh(r.fit[1],r.col),driverMesh(r.fit[0]));
  const deer = team(r.fit[2]); body.add(...deer);
  const sh = new THREE.Mesh(shadowGeo,shadowMat); sh.scale.set(1.4,1,3.4); sh.position.set(0,.03,-1.4); sh.frustumCulled = false; const crown = mesh(CROWN); crown.position.y = 4.9; const bub = new THREE.Mesh(new THREE.SphereGeometry(2.2,14,10),SHIELD); bub.position.y = 1.4; bub.frustumCulled = false; g.add(body,sh,crown,bub); scene.add(g);
  const tag = document.createElement("div"); tagBox.append(tag);
  const loot = new THREE.Group(); [[0,2.9,1.2],[-.65,2.5,1.5],[.65,2.6,1.5],[0,3.7,1.3],[-.6,3.4,1.5],[.6,3.5,1.4]].forEach((p,i) => { const q = mesh(GIFTS[i%4]); q.position.set(...p); q.rotation.set(.2*i,i,.15*i); q.scale.setScalar(.75); q.visible = false; loot.add(q); }); body.add(loot);
  return r.m = { g, body, deer, crown, bub, tag, loot };
}
function dropModel(r){ if (r.m) { scene.remove(r.m.g); r.m.tag.remove(); r.m = null; } }
const grump = new THREE.Group(); { const b = mesh(sleighGeo("#2a2140","#130e22",true)); b.scale.setScalar(1.15); grump.add(b); grump.visible = false; scene.add(grump); }
const tv = new THREE.Vector3();
function project(x,y,z){ tv.set(x,y,z).applyMatrix4(cam.matrixWorldInverse); if (tv.z > -1) return null; const q = tv.z*tv.z; tv.x += q*BEND.x.value; tv.y -= q*BEND.y.value; tv.applyMatrix4(cam.projectionMatrix); return [(tv.x+1)/2*innerWidth,(1-tv.y)/2*innerHeight]; }
function drawRacers(rs, t, top){
  for (const r of rs) {
    const m = model(r), z = -(r.rd-camD), vis = alive(r) && z < 4 && z > -210; m.g.visible = vis; if (!vis) { m.tag.style.display = "none"; continue; }
    m.g.position.set(r.rx,0,z); m.body.rotation.set(r.boost > 0 ? .1 : 0, -r.tilt*.3 + (r.spin > 0 ? r.spin*Math.PI*2 : 0), -r.tilt*.2); m.body.position.y = Math.abs(Math.sin(t*9+r.rx))*.09*(r.v > 1 ? 1 : 0);
    m.deer.forEach((d,i) => { d.position.y = r.v > 1 ? Math.abs(Math.sin(t*11+i*1.6+r.col))*.4 : 0; d.rotation.x = r.v > 1 ? Math.sin(t*11+i*1.6+r.col)*.13 : 0; });
    m.crown.visible = r === top; m.crown.rotation.y = t*2; m.bub.visible = !!r.sh; m.body.visible = !(r.imm > 0 && r.spin <= 0 && Math.sin(t*34) > .3);
    if (r.boost > 0 && Math.random() < .7) burst(r.rx+(Math.random()-.5),.5,r.rd-1.6,Math.random() < .5 ? "#ffc23d" : "#ff7a3d",1);
    const x = mult(r.p); if (m.pile !== x) { m.pile = x; m.loot.children.forEach((q,i) => q.visible = i < (x-1)*2); }
    if (r.v > 1 && r.fit.includes(3) && Math.random() < .16) burst(r.rx+(Math.random()-.5)*2,1+Math.random()*1.5,r.rd-1,"#ffd75e",1);
    const show = phase === "race" && z < 1 && (r === me || r === top || r === me?.rev?.id || !r.bot || z > -26), p = show && project(r.rx,r === me ? 4.9+.5*(x-1)*.6 : r === top ? 5.4 : 4.3,z);
    if (p) { const hot = me?.rev?.id === r.id, txt = r === me ? `${r.p}${x > 1 ? "  ×"+x : ""}` : `${hot ? "Revenge: " : r === top ? "Most wanted: " : ""}${r.name} ${r.p}${x > 1 ? " ×"+x : ""}`; if (r.tt !== txt) { r.tt = txt; m.tag.textContent = txt; } m.tag.className = hot ? "hot" : r === me ? "mine m"+x : r === top ? "top1" : ""; m.tag.style.display = ""; m.tag.style.opacity = r !== top && z < -48 ? 0 : 1; m.tag.style.transform = `translate(${p[0]|0}px,${p[1]|0}px) translate(-50%,-100%)`; } else m.tag.style.display = "none";
  }
}

/* ---------- interface ---------- */
let sayT = 0;
function say(a,b,cls="",ms=1500){ const e = $("#say"); e.className = cls; const x = document.createElement("b"); x.textContent = a; e.replaceChildren(x); if (b) { const s = document.createElement("span"); s.textContent = b; e.append(s); } clearTimeout(sayT); sayT = setTimeout(() => e.textContent = "", ms); }
function feed(m){ const p = document.createElement("p"); p.textContent = m; const f = $("#feed"); f.append(p); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => p.remove(),4500); }
function bump(){ if (calm) return; $("#pres").animate([{ transform: "scale(1.25)" },{ transform: "none" }],160); }
function dot(c){ const d = document.createElement("span"); d.className = "dot"; d.style.background = COLS[c]; return d; }
function ask(c){ const q = question(c), e = $("#q"); e.className = ""; e.hidden = false; e.querySelector("h2").textContent = q.q; e.querySelector(".bar").hidden = false; e.querySelector("p").hidden = true; q.a.forEach((a,i) => { paintGate(i,a); const l = e.querySelectorAll("li")[i]; l.className = ""; l.firstChild.textContent = a; l.lastChild.textContent = ""; }); document.body.classList.add("asking"); Sound.fx.ask(); }
function reveal(c){ const q = question(c), e = $("#q"), l = lane(me.x); e.className = "done"; e.querySelector(".bar").hidden = true; e.querySelectorAll("li").forEach((x,i) => { x.className = i === q.ok ? "ok" : i === l ? "no" : ""; x.lastChild.textContent = ""; }); const p = e.querySelector("p"); p.textContent = q.f; p.hidden = false; const id = race.i; setTimeout(() => { if (race.i === id && gated === c) { e.hidden = true; document.body.classList.remove("asking"); } },4100); }
function show(){ $("#lobby").hidden = phase !== "lobby"; $("#hud").hidden = phase === "lobby"; $("#hud").style.visibility = phase === "results" ? "hidden" : ""; $("#results").hidden = phase !== "results"; evShown = -1; if (phase === "race") { $("#shed").hidden = true; setZone(0); document.activeElement?.blur(); } }
function brief(){ // the rules, in front of every player, before the first race of the day
  const b = $("#brief"), t = T(); if (phase !== "race" || Unwrap.open) { b.hidden = true; return; }
  if (briefed && !briefEnd) { b.hidden = true; return; }
  if (!briefEnd) { briefEnd = t < -5 ? -3.6 : t + 9; briefed = true; b.hidden = false; }
  if (t >= briefEnd) { b.hidden = true; return; }
  const ps = Net.peers().filter(p => p.data?.in && p.data.g?.i === race.i && now()-(seenAt[p.id]||0) < 5000), n = ps.filter(p => p.data.rd === race.i).length + (ready === race.i ? 1 : 0), late = briefEnd > 0;
  $("#brief small").textContent = late ? "The race is already on" : `Starts in ${Math.ceil(-t)}` + (ps.length ? `. ${n} of ${ps.length+1} ready` : ""); $("#ready").textContent = late ? "Got it, race" : ready === race.i ? "Waiting for the others" : "I'm ready"; $("#ready").disabled = ready === race.i;
  if (!late && n === ps.length+1 && host() && !race.e && t < -5) { race.e = 1; race.start = now()+4000; send(); }
}
function setReady(){ if ($("#brief").hidden) return false; if (briefEnd > 0) briefEnd = -99; else { ready = race.i; Sound.fx.lane(); send(); } brief(); return true; }
let hudT = 0;
function botColours(){ const used = new Set(list().filter(r => !r.bot).map(r => r.col)); for (const r of list()) if (r.bot) { let c = r.col; for (let i = 0; used.has(c) && i < 8; i++) c = (c+1)%8; r.col = c; used.add(c); } }
function hud(t){
  botColours(); const k = clock(t), { c, u, lap, th, h } = k, o = rank().filter(alive), left = Math.max(0,Math.ceil(k.on ? HEAT-th : 0));
  $("#pres").textContent = me.b; $("#clock").textContent = t < 0 || k.on ? `${left/60|0}:${String(left%60).padStart(2,"0")}` : ""; $("#clock").className = left <= 10 ? "end" : ""; $("#round").textContent = h === HEATS-1 ? "Final, double" : `Round ${h+1} of ${HEATS}`;
  const n = o.indexOf(me)+1; $("#rank").textContent = `banked, ${n}${["th","st","nd","rd"][n < 4 ? n : 0]} of ${o.length}`;
  $("#board").replaceChildren(...o.slice(0,8).map(r => { const li = document.createElement("li"), s = document.createElement("span"), b = document.createElement("b"); li.className = r === me ? "you" : ""; s.textContent = r.name; b.textContent = total(r); li.append(dot(r.col),s,b); return li; }));
  $("#boost").classList.toggle("no",me.ch < 1); $("#boost").querySelectorAll("s").forEach((s,i) => s.className = me.ch >= i+1 ? "on" : "");
  if (!$("#mid").hidden) $("#mid small").textContent = `Starts in ${Math.max(0,Math.ceil(SLOT-th))}`;
  if (k.on && lap && evShown !== c && u < 2) { evShown = c; say("The Grump is out","He takes the whole sack from whoever is last","grump",1900); Sound.fx.grump(); }
  const hunted = k.on && lap && u > 1.5 && u < STRIKE, lo = lastOne(), v = $("#vig"); v.style.opacity = hunted && lo === me ? .5+.4*Math.sin(t*9) : 0;
  if (hunted && u > 2.2 && lo === me && !$("#say").firstChild) say(`You're last! ${Math.ceil(STRIKE-u)}`,"Boost, or lose the lot","grump",300);
  const bh = $("#bank"), bl = bankLane(c), bo = k.on && u > 2.4 && u < BANK; bh.hidden = !bo;
  if (bo) { const x = mult(me.p), v = me.p*x*(h === HEATS-1 ? 2 : 1), inl = lane(me.x) === bl; bh.className = inl ? "in" : ""; bh.textContent = inl ? `Banking ${v} in ${Math.ceil(BANK-u)}` : `${bl ? "" : "◀ "}Bank ${v} on the ${bl ? "right ▶" : "left"}`; }
  const go = $("#finish"); go.hidden = !(k.on && lap === LAPS-1 && u > GATE+1.5); if (!go.hidden) go.textContent = `Finish line in ${left}. Protect your sack`;
  // someone lining up a robbery behind you
  let near = null; for (const r of list()) { const g = me.d-r.rd; if (r !== me && alive(r) && g > 1.5 && g < 26 && (!near || g < me.d-near.rd)) near = r; }
  const tl = $("#tail"); tl.hidden = !near || t < 1 || !k.on || (u > ASK && u < GATE+1) || (near.bot && near.boost <= 0 && me.d-near.rd > 14); if (near) { tl.textContent = `▲ ${near.name} ${Math.round(me.d-near.rd)} m`; const p = project(near.rx,0,1); tl.style.left = clamp(p ? p[0] : innerWidth/2,70,innerWidth-190) + "px"; tl.style.transform = "translateX(-50%)"; tl.style.background = near.boost > 0 ? "#e5304b" : "#071629cc"; }
}
let whoSig = "";
function lobby(){ freeColour(); freeAlias();
  const ps = Net.peers().filter(p => p.data?.in && now()-(seenAt[p.id]||0) < 9000), s = Net.status();
  const n = $("#net"); n.className = s === "live" ? "live" : ""; n.textContent = s === "live" ? (ps.length ? `Live. ${ps.length+1} of you are here` : "Live. Waiting for others, or go solo") : s === "wait" ? "Connecting to other players…" : (Net.soloNote || "Solo only. Sign in to Claude to play with others");
  const all = [{ nm: (myName||"You") , col: myCol, w: wins, me: 1, tt: alias },...ps.map(p => ({ ...p.data, id: p.id, me: 0 }))];
  const sig = JSON.stringify([Net.owner(),Locker.fit,all.map(p => [p.id,p.nm,p.col,p.w,p.tt,p.f])]); if (sig !== whoSig) { whoSig = sig; $("#who").replaceChildren(...all.map(p => { const li = document.createElement("li"), t = document.createElement("span"); const lg = p.me ? Locker.fit : cleanFit(p.f), lk = lg.indexOf(3); t.textContent = String(p.nm||"Rookie").slice(0,12) + (p.tt !== undefined ? ", " + TITLES[clamp(num(p.tt)|0,0,TITLES.length-1)] : "") + (num(p.w) ? `, ${num(p.w)|0} won` : ""); li.append(dot(clamp(num(p.col)|0,0,7)),t); if (lk >= 0) { const b = document.createElement("b"); b.className = "leg"; b.textContent = ITEMS["dsr"[lk]+3][0]; li.append(b); } if (Net.owner() && p.id) { const b = document.createElement("button"); b.className = "boot"; b.textContent = "Boot"; b.setAttribute("aria-label","Boot "+t.textContent); b.onclick = () => { Net.boot(p.id); lobby(); }; li.append(b); } return li; })); }
  const o = openRace(); $("#solo").hidden = !ps.length && !o; $("#start").textContent = o ? "Jump in" : "Start race"; if (o) { $("#hint").textContent = "A race is on right now"; return ps; }
  const b = Math.max(0,SEATS-all.length), best = +store.get("best",0); $("#hint").textContent = (all.length > 1 ? "Starts it for everyone" : "Three quick rounds") + (b ? `, with ${b} bot${b > 1 ? "s" : ""}` : "") + (best ? `. Your best: ${best}` : "");
  return ps;
}
const park = {};
function parade(ps, t){ // sleighs lined up behind the lobby
  const ids = { me: { name: myName||"You", col: myCol, fit: Locker.fit } }; ps.slice(0,5).forEach(p => ids[p.id] = { name: String(p.data.nm||"Rookie").slice(0,12), col: clamp(num(p.data.col)|0,0,7), fit: cleanFit(p.data.f) });
  const ks = Object.keys(ids); BOTS.forEach((b,i) => { if (ks.length + i < SEATS) ids["b"+i] = { name: b[0], col: b[1], fit: b[4] }; });
  for (const k in park) if (!ids[k]) { dropModel(park[k]); delete park[k]; }
  Object.keys(ids).forEach((k,i) => { const r = park[k] ||= newRacer(k,"",0,true); r.name = ids[k].name; r.col = ids[k].col; r.fit = ids[k].fit; r.rx = [0,-3.4,3.4,-6.2,6.2,0][i]; r.rd = [0,-3,-3,-7,-7,-9][i]; r.v = 0; r.boost = 0; });
  drawRacers(Object.values(park),t,null); for (const k in park) park[k].m.tag.style.display = "none";
}

/* ---------- presents and the garage ---------- */
function openGift(){
  if (Unwrap.open || !Locker.gifts) return; Sound.start(); Unwrap.start(); tapAt = now(); document.body.classList.add("gifting"); const g = $("#gift"); g.className = "wait"; g.hidden = false;
  $("#gift h2").textContent = "A present for you"; $("#gift p").textContent = "Click to unwrap"; $("#gift b").textContent = ""; $("#gift .actions").hidden = true; Sound.fx.ask();
}
function tapGift(){
  if (!Unwrap.open || Unwrap.done) return; tapAt = now(); const c = Unwrap.hit(myCol);
  if (!c) { Sound.fx.rip(); $("#gift h2").textContent = $("#gift p").textContent === "Click to unwrap" ? "Keep going" : "One more"; $("#gift p").textContent = "Click again"; return; }
  const g = $("#gift"), T = c === "bonus" ? 0 : +c[1]; g.className = "t"+T; Sound.fx.reveal(T); shake = 1;
  if (c === "bonus") { const l = +store.get("loot",0)+250; store.set("loot",l); if (race?.paid) race.paid.was += 250; $("#gift b").textContent = "You have the full set"; $("#gift h2").textContent = "+250 career loot"; $("#gift p").textContent = pick(JOKES).join(" "); }
  else { Locker.wear(c); if (phase !== "race" && me) me.fit = Locker.fit; $("#gift b").textContent = TIER[T]; $("#gift h2").textContent = ITEMS[c][0]; $("#gift p").textContent = `${ITEMS[c][1]} ${Locker.own.length} of ${COLLECT.length} collected.`; }
  $("#gift .actions").hidden = phase === "race"; $("#more").textContent = Locker.gifts ? `Unwrap another (${Locker.gifts})` : "Nice, wear it"; badges();
}
function nudge(){ // presents cannot be missed: when time is short and nobody clicks, they open themselves, a layer at a time
  if (!Unwrap.open) return; const idle = now()-tapAt, t = T(), lead = phase === "race" && t < 0;
  if (Unwrap.done) { if (idle > 2600 && lead) closeGift(); return; }
  if (phase === "race" ? idle > (lead ? 1000 : $("#gift p").textContent === "Click to unwrap" ? 4500 : 1000) : phase === "lobby" && openRace() && now() < open.start && idle > 1500) tapGift();
}
function closeGift(){ if (!Unwrap.open) return; if (!Unwrap.done && phase === "race") while (!Unwrap.done) Unwrap.hit(myCol) && Locker.wear(Unwrap.code); if (me && (phase !== "race" || T() < 0)) me.fit = Locker.fit; Unwrap.stop(); $("#gift").hidden = true; document.body.classList.remove("gifting"); badges(); }
function badges(){ const n = Locker.gifts; $("#unwrap").hidden = $("#unwrap2").hidden = !n; $("#unwrap").textContent = $("#unwrap2").textContent = n > 1 ? `Unwrap ${n} presents` : "Unwrap your present"; $("#garage").textContent = $("#garage2").textContent = `Garage, ${Locker.own.length} of ${COLLECT.length}`; }
function garage(){
  const pics = Snaps(myCol); $("#shed").hidden = false; $("#shed h2").textContent = `Your garage, ${Locker.own.length} of ${COLLECT.length}`;
  $("#racks").replaceChildren(...Object.keys(KINDS).map((k,i) => { const s = document.createElement("section"), h = document.createElement("h3"), d = document.createElement("div"); h.textContent = KINDS[k];
    d.append(...[0,1,2,3].map(n => { const c = k+n, has = !n || Locker.own.includes(c), b = document.createElement("button"), im = new Image(), t = document.createElement("strong"), e = document.createElement("small"); im.src = pics[c]; im.alt = ""; t.textContent = has ? ITEMS[c][0] : "Locked"; e.textContent = TIER[n]; e.style.color = TIERCOL[n]; b.className = has ? "" : "no"; b.disabled = !has; b.setAttribute("aria-pressed",Locker.fit[i] === n); b.style.setProperty("--t",TIERCOL[n]); b.append(im,t,e); b.onclick = () => { Locker.wear(c); if (me) me.fit = Locker.fit; send(); garage(); }; return b; })); s.append(h,d); return s; }));
}

/* ---------- main loop ---------- */
let W = 0, HH = 0, look = 1.9, jokeT = 0, slowT = 0, frames = 0;
function resize(){ if (W === innerWidth && HH === innerHeight) return; W = innerWidth; HH = innerHeight; ren.setSize(W,HH,false); cam.aspect = W/HH; }
function frame(){
  requestAnimationFrame(frame); const t0 = now(), dt = Math.min(.1,(t0-last)/1000); last = t0; resize();
  const t = race ? T() : t0/1000;
  if (phase === "race") { sim(dt); }
  const inRace = phase !== "lobby" && me, tall = cam.aspect < 1;
  BEND.x.value = inRace && !calm ? Math.sin(me.d/330)*.0011 : 0;
  if (inRace) {
    if (Object.keys(park).length) for (const k in park) { dropModel(park[k]); delete park[k]; }
    camD = me.d; const k = me.boost > 0 ? 1 : 0; cam.fov = lerp(cam.fov,(tall ? 76 : 62)+k*13,Math.min(1,dt*5)); shake = Math.max(0,shake-dt*2.2); const sh = calm ? 0 : shake*shake*.5;
    cam.position.set(me.x*(tall ? .95 : .8)+(Math.random()-.5)*sh, 7.3+(Math.random()-.5)*sh, 12.5); look = lerp(look,$('#q').hidden ? 1.4 : tall ? 4.5 : 4.8,Math.min(1,dt*3)); cam.lookAt(me.x*(tall ? .9 : .65),look,-13); cam.rotation.z += (calm ? 0 : -me.tilt*.025);
    if (phase === "results") { cam.position.set(Math.sin(t0/2600)*7,4,-9); cam.lookAt(me.x,1.8,0); }
  } else { camD = 0; const a = Math.sin(t0/4200)*.35; cam.fov = tall ? 62 : 44; cam.position.set(Math.sin(a-.45)*17,4.4,-Math.cos(a-.45)*17); cam.lookAt(0,1.6,2); }
  if (inRace) cam.clearViewOffset(); else { const wide = W > 760; cam.setViewOffset(W,HH,wide ? -W*.2 : 0,wide ? HH*.24 : HH*.13,W,HH); }
  cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  if (zone < 0) setZone(0);
  roadside(inRace ? camD : 100*0);
  const k = clock(race ? t : 0), { c, u, th, lap } = k, gz = (GATE-u)*V, gv = phase === "race" && k.on && asked === c && gz > -9; const bz = (BANK-u)*V, bv = phase === "race" && k.on && u < BANK+.4 && u > 2; { const g = gates[3]; g.g.visible = bv; if (bv) { g.g.position.set(laneX(bankLane(c)),0,-bz); g.v.material.opacity = .4+.2*Math.sin(t*8); } } gates.forEach((g,i) => { if (i > 2) return; g.g.visible = gv; g.g.position.z = -gz; g.v.material.opacity = gated !== c && i === lane(me?.x||0) ? .6 : .2; });
  const hunt = phase === "race" && k.on && lap && u > .5 && u < STRIKE+.3 ? lastOne() : null; grump.visible = !!(hunt || mug) && phase === "race";
  if (mug) grump.position.set(mug.x||0,1.6+Math.sin(t*5)*.4,-(mug.d-camD)); else if (hunt) { const k = clamp((u-.5)/(STRIKE-.5),0,1); grump.position.set(hunt.rx+Math.sin(t*2.2)*2.6*(1-k*.6),lerp(9,3.8,k)+Math.sin(t*4)*.3,-(hunt.rd+7-camD)); } if (grump.position.z > (hunt === me && !mug ? 0 : -4)) grump.visible = false; grump.rotation.z = Math.sin(t*3)*.12;
  if (inRace) drawRacers(list(),t0/1000%1000,leader());
  if (phase === "race") { if (t0-hudT > 90) { hudT = t0; hud(t); } $("#q .bar i").style.transform = `scaleX(${clamp((GATE-u)/(GATE-ASK),0,1)})`; if (asked === c && gated !== c) $("#q").querySelectorAll("li").forEach((l,i) => { const on = i === stake.l; if (l.classList.contains("on") !== on || on) { l.classList.toggle("on",on); l.lastChild.textContent = on ? "worth +"+stake.v : "now +"+stakeAt(c,u); } else l.lastChild.textContent = "now +"+stakeAt(c,u); }); }
  if (phase === "lobby") { const ps = Net.peers().filter(p => p.data?.in); parade(ps,t0/1000%1000); if (t0-hudT > 400) { hudT = t0; lobby(); } if (t0 > jokeT) { jokeT = t0+9000; const j = pick(JOKES); $("#joke").textContent = j[0]+" "+j[1]; } }
  particles(dt,phase === "race" && me ? me.v : 0);
  if (Unwrap.open) Unwrap.draw(ren,cam.aspect,dt); else ren.render(scene,cam);
  if (dt > .034) slowT++; if (++frames === 120) { if (slowT > 60 && ren.getPixelRatio() > 1) ren.setPixelRatio(Math.max(1,ren.getPixelRatio()*.75)), W = 0; frames = slowT = 0; }
}
let lastSend = 0;
setInterval(() => {
  receive(); nudge(); brief(); const t = now(); if (document.hidden && phase === "race") { for (let g = Math.min(2,(t-last)/1000); g > 0; g -= .1) sim(Math.min(g,.1)); last = t; }
  if ((phase !== "lobby" || entered) && t-lastSend > (phase === "race" ? 75 : 800)) { lastSend = t; send(); }
},25);

/* ---------- controls ---------- */
let drag = 0; const ptr = new Map();
const map = { ArrowLeft: "l", a: "l", A: "l", ArrowRight: "r", d: "r", D: "r" };
addEventListener("keydown",e => { if (booted) return; if (phase !== "race") { if (Unwrap.open) { if ([" ","Enter"].includes(e.key) && e.target.tagName !== "BUTTON") { e.preventDefault(); tapGift(); } return; } if (e.key === "Enter" && phase === "lobby" && e.target.tagName !== "BUTTON") { if (e.target === nameBox && !Locker.own.length) nameBox.blur(); else go(); } return; }
  if ([" ","Enter"].includes(e.key) && !$("#brief").hidden) { e.preventDefault(); if (!e.repeat) setReady(); return; } if (Unwrap.open && [" ","Enter"].includes(e.key)) { e.preventDefault(); if (!e.repeat) tapGift(); return; } if (map[e.key]) { keys[map[e.key]] = 1; e.preventDefault(); } if ([" ","ArrowUp","w","W"].includes(e.key)) { e.preventDefault(); if (!e.repeat) boost(); } });
addEventListener("keyup",e => { if (map[e.key]) keys[map[e.key]] = 0; }); addEventListener("blur",() => { keys.l = keys.r = 0; });
const cv = $("#c");
cv.addEventListener("pointerdown",e => { if (ptr.size) { boost(); return; } ptr.set(e.pointerId,{ x: e.clientX, sx: e.clientX, t: now(), mv: 0 }); try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
cv.addEventListener("pointermove",e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX-p.x; p.x = e.clientX; p.mv += Math.abs(dx); drag += dx/clamp(innerWidth,320,900)*31; });
const up = e => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(e.pointerId); if (e.type === "pointerup" && p.mv < 9 && now()-p.t < 260) boost(); };
cv.addEventListener("pointerup",up); cv.addEventListener("pointercancel",up);
$("#boost").addEventListener("pointerdown",e => { e.preventDefault(); boost(); });
$("#boost").addEventListener("click",e => { if (e.detail === 0) boost(); });
addEventListener("contextmenu",e => e.preventDefault());

COLS.forEach((c,i) => { const b = document.createElement("button"); b.style.background = c; b.setAttribute("aria-label","Colour "+(i+1)); b.setAttribute("aria-pressed",i === myCol); b.onclick = () => { myCol = i; chosen = true; store.set("col",i); document.querySelectorAll("#cols button").forEach((x,j) => x.setAttribute("aria-pressed",j === i)); enter(); }; $("#cols").append(b); });
const nameBox = $("#name"); nameBox.value = myName; nameBox.onchange = () => { typed = 0; if (myName) welcome(); }; nameBox.oninput = () => { typed = now(); myName = nameBox.value.trim().slice(0,12); store.set("name",myName); if (myName) enter(); };
function enter(){ entered = true; Sound.start(); }
function welcome(){ // the first present, as soon as there is a name to put on it
  Locker.welcome(); badges(); if (Locker.gifts && phase === "lobby") { openGift(); return true; } return false; }
function go(solo){ if (Unwrap.open || booted) return; if (!myName) { myName = pick(["Rookie","Snowflake","Tinsel","Jingles"]); nameBox.value = myName; } Sound.start(); if (welcome()) return; if (solo) { Net.alone(true); alone = true; start(); return; } const o = openRace(); if (o) { o.adopt = now(); begin(o); send(); } else start(); }
$("#start").onclick = () => go(); $("#solo").onclick = () => go(true); $("#ready").onclick = setReady; $("#again").onclick = () => { if (Unwrap.open) return; if (Locker.gifts) { openGift(); return; } Sound.start(); start(); };
$("#unwrap").onclick = $("#unwrap2").onclick = openGift; $("#garage").onclick = $("#garage2").onclick = garage; $("#shut").onclick = () => { $("#shed").hidden = true; };
$("#gift").addEventListener("pointerdown",e => { if (e.target.tagName !== "BUTTON") tapGift(); }); $("#tap").onclick = e => { if (e.detail === 0) tapGift(); }; $("#tap").addEventListener("pointerdown",tapGift);
$("#more").onclick = () => { if (Locker.gifts) { Unwrap.stop(); openGift(); } else closeGift(); }; $("#later").onclick = closeGift;
function leave(){ Net.alone(false); alone = false;  phase = "lobby"; briefEnd = 0; newAlias(); for (const k in R) { dropModel(R[k]); delete R[k]; } me = null; race = null; for (const k in chunks) chunks[k].forEach(freeItem); chunks = {}; zone = -1; show(); }
$("#back").onclick = leave;
Net.onBoot(id => { if (id !== myId && id !== Net.id()) { if (R[id]) { dropModel(R[id]); delete R[id]; } return; }
  closeGift(); leave(); entered = false; booted = true; $("#shed").hidden = true; $("#brief").hidden = true; $("#out").hidden = false; });
$("#mute").onclick = e => { e.target.textContent = Sound.toggle() ? "Sound on" : "Sound off"; e.target.blur(); };
document.addEventListener("pointerdown",() => Sound.start(),{ once: true });
window.STA = { get s(){ return { phase, race, me, R, t: T(), wins, host: host(), myId }; }, skip(s){ race.start -= s*1000; }, keys, get chunks(){ return chunks; }, question, laneX, boost, lane, clock, bankLane, Locker, openGift, tapGift };
if (myName) Locker.welcome(); badges(); lobby(); requestAnimationFrame(frame);
}
