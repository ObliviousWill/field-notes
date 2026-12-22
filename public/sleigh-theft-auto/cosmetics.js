// Collectables. Purely cosmetic: nothing here changes speed, scoring or odds.
// Code = kind letter (d driver, s sleigh, r reindeer) + number. 0 is what everyone starts with.
const KINDS = { d: "Drivers", s: "Sleighs", r: "Pulled by" };
const TIER = ["Standard", "Common", "Icon", "LEGEND"], TIERCOL = ["#b9d2ea", "#5cc8ff", "#d07bff", "#ffc23d"];
const ITEMS = {
  d0: ["Santa", "The original suspect."], d1: ["Shift Elf", "Eleven months of overtime. Now it's personal."], d2: ["Snow Boss", "Cold hands. Colder heart. Avoid radiators."], d3: ["Mrs Claus", "She ran the whole operation all along."],
  s0: ["Standard sleigh", "One careful owner."], s1: ["Candy Racer", "Striped for speed. Slightly sticky."], s2: ["Gingerbread Getaway", "The evidence is edible."], s3: ["Solid Gold Sleigh", "Subtle, it is not."],
  r0: ["Reindeer", "Reliable. Mostly."], r1: ["Husky Squad", "Four very good accomplices."], r2: ["Penguin Pull", "They took a wrong turn at the South Pole."], r3: ["Rudolph", "The nose. The myth. The LEGEND."]
};
const COLLECT = Object.keys(ITEMS).filter(k => k[1] !== "0");

function driverGeo(k){
  const L = { 0: ["#d8263f","#f0b48c"], 1: ["#2a9a4d","#f0b48c"], 2: ["#ffffff","#ffffff"], 3: ["#b3142f","#f2bd98"] }[k], [suit,skin] = L, w = "#ffffff";
  const p = [[ball(.55,9), suit, [0,1.6,-.15], [0,0,0], [1,1.1,.9]], [ball(k === 2 ? .42 : .36,9), skin, [0,2.42,-.18]]];
  if (k === 2) p.push([cyl(.06,.05,.95,5), "#6b4528", [-.6,1.85,-.55], [1.2,0,.35]], [cyl(.06,.05,.95,5), "#6b4528", [.6,1.85,-.55], [1.2,0,-.35]], [cyl(.52,.52,.07,12), "#1c2233", [0,2.76,-.18]], [cyl(.33,.36,.62,12), "#1c2233", [0,3.08,-.18]], [cyl(.375,.375,.13,12), "#e5304b", [0,2.86,-.18]], [cone(.09,.5,6), "#ff8b2b", [0,2.42,-.78], [-H,0,0]], [ball(.06,5), "#1c2233", [-.15,2.55,-.55]], [ball(.06,5), "#1c2233", [.15,2.55,-.55]], [new T3.TorusGeometry(.4,.12,5,10), "#e5304b", [0,2.08,-.16], [H,0,0]], [box(.2,.7,.1), "#e5304b", [.25,1.75,.38], [0,0,.2]]);
  else p.push([box(.2,.2,.8), suit, [-.52,1.75,-.6], [.2,.15,0]], [box(.2,.2,.8), suit, [.52,1.75,-.6], [.2,-.15,0]], [ball(.14,6), k === 1 ? "#ffc845" : w, [-.46,1.85,-1.02]], [ball(.14,6), k === 1 ? "#ffc845" : w, [.46,1.85,-1.02]]);
  if (k === 0) p.push([cyl(.4,.42,.16,10), w, [0,2.62,-.18]], [cone(.37,.75,9), suit, [0,3.02,-.1], [.35,0,0]], [ball(.14,6), w, [0,3.32,.12]], [ball(.3,7), w, [0,2.24,-.42], [0,0,0], [1,1.1,.7]]);
  if (k === 1) p.push([cyl(.4,.44,.15,10), "#ffc845", [0,2.64,-.18]], [cone(.38,1.05,9), suit, [0,3.18,-.02], [.5,0,0]], [ball(.15,6), "#ffc845", [0,3.62,.26]], [cone(.11,.5,5), skin, [-.52,2.5,-.18], [0,0,1.15]], [cone(.11,.5,5), skin, [.52,2.5,-.18], [0,0,-1.15]], [new T3.TorusGeometry(.42,.13,5,10), "#e5304b", [0,2.05,-.16], [H,0,0]], [ball(.07,5), "#e8896a", [0,2.4,-.55]]);
  if (k === 3) p.push([ball(.41,9), "#f4f4fb", [0,2.52,-.1], [0,0,0], [1,.95,1]], [ball(.27,8), "#f4f4fb", [0,2.98,.02]], [new T3.TorusGeometry(.27,.06,5,12), "#ffc845", [0,2.84,0], [H,0,0]], [cone(.07,.22,4), "#ffc845", [-.2,3.06,-.24]], [cone(.09,.32,4), "#ffc845", [0,3.14,-.28]], [cone(.07,.22,4), "#ffc845", [.2,3.06,-.24]], [new T3.TorusGeometry(.13,.03,4,10), "#ffc845", [-.15,2.44,-.55]], [new T3.TorusGeometry(.13,.03,4,10), "#ffc845", [.15,2.44,-.55]], [new T3.TorusGeometry(.46,.18,6,12), w, [0,2.0,-.15], [H,0,0]], [ball(.09,5), "#ffc845", [0,1.95,-.72]]);
  return merge(p);
}
function rideGeo(k, col, dark){
  const sh = new T3.Shape(); sh.moveTo(-1.5,.5); sh.lineTo(1.0,.5); sh.quadraticCurveTo(1.75,.55,1.7,1.35); sh.quadraticCurveTo(1.25,1.0,.6,1.05); sh.lineTo(-.5,1.05); sh.quadraticCurveTo(-1.1,1.15,-1.5,2.0); sh.quadraticCurveTo(-1.95,1.9,-1.8,1.2); sh.closePath();
  const slab = d => new T3.ExtrudeGeometry(sh, { depth: d, bevelEnabled: true, bevelSize: .07, bevelThickness: .035, bevelSegments: 1, curveSegments: 6 });
  const rn = new T3.TubeGeometry(new T3.CatmullRomCurve3([[-1.8,.12],[0,.08],[1.5,.1],[2.05,.4],[1.9,.8]].map(([x,y]) => new T3.Vector3(x,y,0))), 14, .07, 5), f = [0,H,0];
  const trim = ["#ffc845","#ffffff","#ffffff","#fff4c2"][k], sack = "#8a5a34", p = [];
  if (k === 1) for (let i = 0; i < 7; i++) p.push([slab(.2), i%2 ? "#ffffff" : col, [-.75+i*.215,0,0], f]);
  else p.push([slab(1.5), [col,0,"#a9642c","#ffbe1a"][k], [-.75,0,0], f]);
  p.push([rn, trim, [-.7,0,0], f], [rn, trim, [.7,0,0], f], [box(1.75,.1,.12), trim, [0,2.0,1.62]], [box(1.72,.12,2), k === 3 ? "#a3122c" : k === 2 ? "#7a431a" : dark, [0,.66,.1]]);
  for (const x of [-.7,.7]) for (const z of [.8,-.7]) p.push([cyl(.05,.05,.45,5), trim, [x,.32,z]]);
  p.push([box(.86,.36,.08), "#ffffff", [0,1.02,1.93]], [box(.66,.07,.1), "#1c2233", [0,1.08,1.94]], [box(.5,.06,.1), "#1c2233", [0,.95,1.94]], [box(.22,.2,.1), "#ff2036", [-.66,1.05,1.92]], [box(.22,.2,.1), "#ff2036", [.66,1.05,1.92]],
    [ball(.78,9), sack, [0,1.55,.98], [0,0,0], [1,1,.75]], [cyl(.18,.34,.35,7), sack, [0,2.3,.95]], [cyl(.24,.24,.09,7), trim, [0,2.2,.95]],
    [box(.42,.42,.42), "#35b6ff", [.5,2.1,.8], [.2,.5,.3]], [box(.1,.44,.44), "#ffffff", [.5,2.1,.8], [.2,.5,.3]], [box(.36,.36,.36), "#ffc23d", [-.5,2.1,.9], [.4,.2,.1]], [box(.08,.38,.38), "#e5304b", [-.5,2.1,.9], [.4,.2,.1]]);
  if (k === 1) for (const s of [-1,1]) for (let i = 0; i < 4; i++) p.push([box(.04,.75,.2), "#ffffff", [s*.86,.8,-.9+i*.6], [.6,0,0]]);
  if (k === 2) { const gum = ["#e5304b","#35b6ff","#ffc23d","#7be38b","#ff7ac0"]; for (const s of [-1,1]) { for (let i = 0; i < 9; i++) p.push([ball(.1,5), "#ffffff", [s*.8,1.12+(i > 6 ? (i-6)*.38 : 0),-1.2+i*.3]]); for (let i = 0; i < 4; i++) p.push([ball(.17,6), i === 1 ? col : gum[i], [s*.84,.78,-1+i*.62], [0,0,0], [.7,1,1]]); }
    for (let i = 0; i < 7; i++) p.push([ball(.11,5), "#ffffff", [-.75+i*.25,1.42,1.84]]); for (let i = 0; i < 5; i++) p.push([ball(.15,6), i === 2 ? col : gum[i], [-.62+i*.31,1.68,1.82]]); }
  if (k === 3) { for (const s of [-1,1]) { for (let i = 0; i < 4; i++) p.push([box(.09,.26,1.5-i*.28), i%2 ? "#ffe27a" : "#fff4c2", [s*(1.0+i*.16),1.25+i*.3,.75+i*.24], [.5,s*.25,-s*.35]]); p.push([new T3.OctahedronGeometry(.17), col, [s*.86,.8,-.6]], [new T3.OctahedronGeometry(.17), "#e5304b", [s*.86,.8,.1]]); } for (let i = 0; i < 5; i++) p.push([cone(.12,.36 + (i === 2 ? .2 : 0),4), "#fff4c2", [-.6+i*.3,2.2,1.62]]); }
  return merge(p);
}
const deerGeo = (nose, r, coat, horn, strap) => merge([
  [ball(.42,8), coat, [0,1.35,0], [0,0,0], [.8,.85,1.5]], [cyl(.14,.22,.7,6), coat, [0,1.8,-.62], [-.5,0,0]], [ball(.24,7), coat, [0,2.15,-.86], [0,0,0], [.8,.9,1.35]], [ball(r,8), nose, [0,2.12,-1.2]],
  [box(.86,.14,.12), strap, [0,1.5,-.35]], [ball(.13,5), "#ffffff", [0,1.55,.62]],
  ...[-1,1].flatMap(s => [[box(.12,.8,.12), "#6d4325", [s*.2,.62,-.42], [.35,0,0]], [box(.12,.8,.12), "#6d4325", [s*.2,.62,.42], [-.35,0,0]], [ball(.05,5), "#1c1410", [s*.15,2.25,-1.05]],
    [cyl(.03,.045,.6,5), horn, [s*.22,2.58,-.76], [0,0,-s*.45]], [cyl(.025,.035,.3,5), horn, [s*.3,2.72,-.88], [-.8,0,-s*.2]], [cyl(.025,.035,.28,5), horn, [s*.42,2.86,-.7], [.5,0,s*.4]]])]);
const HUSKY = merge([[ball(.36,8), "#6d7a8c", [0,.95,0], [0,0,0], [.8,.85,1.6]], [ball(.3,7), "#ffffff", [0,.84,-.1], [0,0,0], [.8,.8,1.6]], [ball(.27,8), "#6d7a8c", [0,1.42,-.66]], [ball(.19,7), "#ffffff", [0,1.36,-.82]], [ball(.06,5), "#1c1410", [0,1.38,-1.03]], [cyl(.09,.13,.55,6), "#ffffff", [0,1.38,.62], [-.7,0,0]], [ball(.13,6), "#6d7a8c", [0,1.62,.42]], [box(.62,.12,.12), "#e5304b", [0,1.08,-.38]],
  ...[-1,1].flatMap(s => [[cone(.1,.28,4), "#4b5666", [s*.15,1.72,-.62]], [ball(.045,5), "#35b6ff", [s*.1,1.5,-.9]], [box(.12,.62,.12), "#ffffff", [s*.17,.38,-.38], [.3,0,0]], [box(.12,.62,.12), "#ffffff", [s*.17,.38,.4], [-.3,0,0]]])]);
const PENGUIN = merge([[ball(.46,9), "#1d2536", [0,.95,0], [0,0,0], [.9,1.35,.85]], [ball(.4,9), "#ffffff", [0,.9,-.12], [0,0,0], [.85,1.25,.8]], [ball(.32,9), "#1d2536", [0,1.72,-.05]], [ball(.22,8), "#ffffff", [0,1.68,-.18]], [cone(.09,.3,5), "#ff9a2b", [0,1.66,-.48], [-H,0,0]], [new T3.TorusGeometry(.3,.09,5,10), "#e5304b", [0,1.43,-.05], [H,0,0]], [box(.15,.42,.07), "#e5304b", [.16,1.2,.34]], [cyl(.3,.32,.1,9), "#ffffff", [0,1.92,-.04]], [cone(.27,.5,8), "#e5304b", [0,2.18,.02], [.25,0,0]], [ball(.09,5), "#ffffff", [0,2.4,.09]],
  ...[-1,1].flatMap(s => [[ball(.05,5), "#10141d", [s*.12,1.76,-.33]], [ball(.3,6), "#1d2536", [s*.46,1.02,0], [0,0,s*.35], [.25,1.2,.6]], [ball(.17,6), "#ff9a2b", [s*.18,.3,-.12], [0,0,0], [.9,.4,1.4]]])]);
const REIN = deerGeo("#2a1a12",.09,"#8f5a33","#e6cfa6","#d8263f"), RUDOLPH = deerGeo("#ff1f35",.2,"#a8683a","#ffd45e","#ffc23d");
const NOSE = merge([[ball(.23,8), "#ff4055", [0,2.12,-1.2]]]);
const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), l = g.createRadialGradient(64,64,2,64,64,64); l.addColorStop(0,"rgba(255,255,255,1)"); l.addColorStop(.25,"rgba(255,255,255,.45)"); l.addColorStop(1,"rgba(255,255,255,0)"); g.fillStyle = l; g.fillRect(0,0,128,128); return new T3.CanvasTexture(c); })();
const haloMat = bendable(new T3.MeshBasicMaterial({ map: glowTex, color: "#ff2a40", transparent: true, depthWrite: false, blending: T3.AdditiveBlending, side: 2, fog: false }));
function rudolph(){ const g = new T3.Group(), a = new T3.Mesh(new T3.PlaneGeometry(2.6,2.6), haloMat), b = new T3.Mesh(new T3.PlaneGeometry(7,7).rotateX(-H), haloMat); a.position.set(0,2.12,-1.25); b.position.set(0,.06,-2.2); a.frustumCulled = b.frustumCulled = false; a.onBeforeRender = (r,sc,c) => { const p = new T3.Vector3(), q = new T3.Quaternion(), k = new T3.Vector3(); a.matrixWorld.decompose(p,q,k); a.matrixWorld.compose(p,c.quaternion,k); }; g.add(mesh(RUDOLPH), mesh(NOSE,GLOW), a, b); return g; }
function team(k){ // whoever is pulling
  const at = (o,x,z,s = 1) => { o.position.set(x,0,z); o.scale.setScalar(s); return o; };
  if (k === 1) return [at(mesh(HUSKY),-.55,-3),at(mesh(HUSKY),.55,-3),at(mesh(HUSKY),-.45,-5),at(mesh(HUSKY),.45,-5)];
  if (k === 2) return [at(mesh(PENGUIN),-.85,-3.1),at(mesh(PENGUIN),.85,-3.1),at(mesh(PENGUIN),0,-4.1,1.1)];
  if (k === 3) return [at(mesh(REIN),-.62,-3.6),at(mesh(REIN),.62,-3.6),at(rudolph(),0,-6.2,1.15)];
  return [at(mesh(REIN),-.62,-3.6),at(mesh(REIN),.62,-3.6)];
}
const geoCache = {};
const driverMesh = k => mesh(geoCache["d"+k] ||= driverGeo(k)), rideMesh = (k,c) => mesh(geoCache["s"+k+c] ||= rideGeo(k,COLS[c],DARK[c]));
// One collectable on its own, sized and centred for showing off
function showpiece(code, col){
  const g = new T3.Group(), k = +code[1]; let o, s = 1, y = 0;
  if (code[0] === "d") { o = driverMesh(k); s = 1.75; y = -1.7; } else if (code[0] === "s") { o = rideMesh(k,col); s = 1.15; y = .1; }
  else { o = k === 3 ? rudolph() : mesh([REIN,HUSKY,PENGUIN][k]); s = [1.15,1.6,1.5,1.2][k]; y = .05; }
  o.scale.setScalar(s); o.position.y = y; g.add(o); return g;
}

const COLS = ["#e5304b","#2fa5ee","#8f4fe0","#f08a24","#18a58a","#e858a8","#f2f5f9","#3c4a63"];
const DARK = ["#7a1022","#0d4f7d","#43208a","#8a430a","#07564a","#842459","#93a3b5","#141c2b"];

/* ---------- what this person owns ---------- */
const Locker = (() => {
  const get = (k,d) => { try { return JSON.parse(localStorage.getItem("sta4-"+k)) ?? d; } catch (e) { return d; } }, set = (k,v) => { try { localStorage.setItem("sta4-"+k,JSON.stringify(v)); } catch (e) {} };
  let own = get("own",[]).filter(c => ITEMS[c]), fit = get("fit",[0,0,0]).map((v,i) => own.includes("dsr"[i]+v) ? v : 0), gifts = +get("gifts",0) || 0, met = get("met",0);
  const save = () => { set("own",own); set("fit",fit); set("gifts",gifts); };
  return {
    get own(){ return own; }, get fit(){ return fit; }, get gifts(){ return gifts; }, get left(){ return COLLECT.filter(c => !own.includes(c)); },
    welcome(){ if (met) return; met = 1; set("met",1); gifts++; save(); },
    award(){ gifts++; save(); },
    roll(){ // never a duplicate. Better tiers are rarer while there is a choice
      if (gifts < 1) return null; gifts--; const pool = this.left, w = c => [0,6,3,1][+c[1]]; let n = Math.random()*pool.reduce((s,c) => s+w(c),0), got = null;
      for (const c of pool) { n -= w(c); if (n <= 0) { got = c; break; } } if (pool.length && !got) got = pool[pool.length-1]; if (got) own.push(got); save(); return got || "bonus"; },
    wear(c){ const i = "dsr".indexOf(c[0]), k = +c[1]; if (k && !own.includes(c)) return; fit = fit.slice(); fit[i] = k; save(); }
  };
})();

/* ---------- the unwrapping, on its own little stage ---------- */
const Unwrap = (() => {
  const sc = new T3.Scene(), cam = new T3.PerspectiveCamera(38,1,.1,80); sc.add(new T3.HemisphereLight("#ffffff","#5a6ea0",.8)); const li = new T3.DirectionalLight("#ffe8c4",.75); li.position.set(-5,8,8); sc.add(li);
  const rayTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 512; const g = c.getContext("2d"); g.translate(256,256); for (let i = 0; i < 14; i++) { g.rotate(Math.PI/7); const l = g.createLinearGradient(0,0,0,256); l.addColorStop(0,"rgba(255,255,255,.9)"); l.addColorStop(1,"rgba(255,255,255,0)"); g.fillStyle = l; g.beginPath(); g.moveTo(0,0); g.lineTo(-30,256); g.lineTo(30,256); g.fill(); } return new T3.CanvasTexture(c); })();
  const rays = new T3.Mesh(new T3.PlaneGeometry(26,26), new T3.MeshBasicMaterial({ map: rayTex, transparent: true, depthWrite: false, opacity: .3 })); rays.position.set(0,2.2,-6); sc.add(rays);
  const floor = new T3.Mesh(new T3.CircleGeometry(5,40).rotateX(-H), new T3.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .16 })); sc.add(floor);
  const beam = new T3.Mesh(new T3.PlaneGeometry(9,9), new T3.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, opacity: 0, blending: T3.AdditiveBlending })); beam.position.set(0,2,-1.6); sc.add(beam);
  const paper = Array.from({ length: 70 }, () => { const m = new T3.Mesh(new T3.PlaneGeometry(.34,.24), new T3.MeshBasicMaterial({ side: 2 })); m.visible = false; m.v = {}; sc.add(m); return m; }); let pi = 0;
  const bg = c => { const k = document.createElement("canvas"); k.width = 8; k.height = 256; const g = k.getContext("2d"), l = g.createLinearGradient(0,0,0,256); l.addColorStop(0,"#0c2340"); l.addColorStop(.62,c); l.addColorStop(1,"#071629"); g.fillStyle = l; g.fillRect(0,0,8,256); return new T3.CanvasTexture(k); };
  const BG = ["#1f5f9a","#1f7fb5","#7a2fa8","#c07a10"].map(bg);
  let box3 = null, hits = 0, kick = 0, prize = null, code = null, t0 = 0, open = false, wrap = "#e5304b", rib = "#ffe9b0";
  const M = (g,c) => new T3.Mesh(g, new T3.MeshLambertMaterial({ color: c }));
  function build(){
    [wrap,rib] = [["#e5304b","#ffe9b0"],["#2f9a4b","#ffd75e"],["#35b6ff","#ffffff"],["#8f4fe0","#ffd75e"]][Math.random()*4|0];
    const g = new T3.Group(), walls = [0,1,2,3].map(i => { const h = new T3.Group(), w = M(new T3.BoxGeometry(2.5,2.1,.08),wrap), r = M(new T3.BoxGeometry(.42,2.12,.12),rib); w.position.y = r.position.y = 1.05; h.add(w,r); h.rem = r; const o = new T3.Group(); o.rotation.y = i*H; h.position.z = 1.21; for (let k = 0; k < 7; k++) { const d = M(new T3.CircleGeometry(.11,10),"#ffffff"); d.position.set((k%2 ? 1 : -1)*(.62+(k%3)*.2),.3+k*.26,.05); h.add(d); } o.add(h); g.add(o); return h; });
    const lid = new T3.Group(), a = M(new T3.BoxGeometry(2.75,.4,2.75),wrap), b = M(new T3.BoxGeometry(.44,.43,2.8),rib), c = M(new T3.BoxGeometry(2.8,.43,.44),rib); lid.add(a,b,c); lid.position.y = 2.25; g.add(lid);
    const bow = new T3.Group(); for (const s of [-1,1]) { const l = M(new T3.TorusGeometry(.42,.13,8,18),rib); l.position.set(s*.45,.38,0); l.rotation.set(0,.5*s,s*.5); l.scale.z = 1.6; const tail = M(new T3.BoxGeometry(.24,.75,.06),rib); tail.position.set(s*.38,.05,.5); tail.rotation.set(-1.15,0,s*.5); bow.add(l,tail); } const kn = M(new T3.SphereGeometry(.24,10,8),rib); kn.position.y = .22; bow.add(kn); bow.position.y = 2.46; g.add(bow);
    g.parts = { walls, lid, bow, strips: [b,c,...walls.map(w => w.rem)] }; sc.add(g); return g;
  }
  function scraps(n, y, cols, sp = 1){ for (let i = 0; i < n; i++) { const m = paper[pi++%paper.length], v = m.v; m.visible = true; m.material.color.set(cols[i%cols.length]); m.position.set((Math.random()-.5)*2,y,(Math.random()-.5)*2); v.x = (Math.random()-.5)*9*sp; v.y = (3+Math.random()*7)*sp; v.z = (Math.random()-.2)*6*sp; v.r = Math.random()*9; v.l = 2.4; } }
  const fly = [];
  function toss(o, vx, vy, vz){ sc.attach(o); fly.push({ o, vx, vy, vz, r: (Math.random()-.5)*9 }); }
  function clear(){ if (box3) sc.remove(box3); if (prize) sc.remove(prize); for (const f of fly) sc.remove(f.o); fly.length = 0; paper.forEach(m => m.visible = false); box3 = prize = null; beam.material.opacity = 0; }
  return {
    get open(){ return open; }, get done(){ return hits >= 3; }, get code(){ return code; },
    start(){ clear(); open = true; hits = 0; code = null; box3 = build(); box3.scale.setScalar(.01); t0 = performance.now(); sc.background = BG[0]; rays.material.color.set("#9fd0ff"); rays.material.opacity = .16; },
    stop(){ open = false; clear(); },
    hit(col){ // each click takes a layer off. Returns the prize code on the last one
      if (!open || hits >= 3) return null; hits++; kick = 1; const p = box3.parts;
      if (hits === 1) { toss(p.bow,2.5,8,2); scraps(12,2.6,[rib,"#ffffff"],.7); return null; }
      if (hits === 2) { p.strips.forEach((s,i) => toss(s,(i%2 ? 1 : -1)*(3+Math.random()*3),3+Math.random()*4,2+Math.random()*2)); p.walls.forEach(w => w.children[0].material.color.set("#b98a5a")); p.lid.children[0].material.color.set("#cfa06c"); p.walls.forEach(w => w.children.slice(1).forEach(d => d.visible = false)); scraps(40,1.4,[wrap,wrap,"#ffffff",rib]); return null; }
      code = Locker.roll(); const T = code === "bonus" ? 0 : +code[1]; toss(p.lid,-2,11,-2); box3.fall = .001; scraps(44,1.6,[TIERCOL[T],"#ffffff",TIERCOL[T]],1.25); sc.background = BG[T]; rays.material.color.set(TIERCOL[T]); beam.material.color.set(TIERCOL[T]); beam.material.opacity = 1;
      if (code === "bonus") { prize = new T3.Group(); [[0,0,0],[-1.2,0,.3],[1.2,0,.3],[-.6,1,.1],[.6,1,.1],[0,2,.1]].forEach((q,i) => { const m = mesh(GIFTS[i%5]); m.position.set(...q); prize.add(m); }); } else prize = showpiece(code,col);
      prize.t = 0; prize.scale.setScalar(.01); sc.add(prize); return code;
    },
    draw(ren, aspect, dt){
      const s = (performance.now()-t0)/1000, bx = BEND.x.value; cam.aspect = aspect; const tall = aspect < .8; cam.position.set(0,3.5,tall ? 15 : 11.5); cam.lookAt(0,tall ? 1.3 : 1.35,0); cam.updateProjectionMatrix(); kick = Math.max(0,kick-dt*3.4);
      if (box3) { const k = Math.min(1,s*2.6), e = 1+.35*Math.sin(k*Math.PI)*(1-k*.5); box3.scale.set(k*e*(1+kick*.16),k*e*(1-kick*.2+(hits < 3 ? Math.sin(s*5)*.018 : 0)),k*e*(1+kick*.16)); box3.rotation.y = -.5+Math.sin(s*1.1)*.22+(hits < 3 ? Math.sin(s*42)*kick*.12 : 0); if (hits === 2) box3.rotation.z = Math.sin(s*26)*.025;
        if (box3.fall) { box3.fall += dt*(2+box3.fall*4); const a = Math.min(H*1.02,box3.fall); box3.parts.walls.forEach(w => w.rotation.x = a); } }
      if (prize) { prize.t += dt; const k = Math.min(1,prize.t*1.7), e = 1-Math.pow(1-k,3), b = 1+.25*Math.sin(k*Math.PI); prize.scale.setScalar(e*b); prize.position.y = .1+Math.sin(k*Math.PI)*1.1+(k === 1 ? Math.sin(prize.t*2)*.07 : 0); prize.rotation.y = Math.PI*.82+prize.t*(k < 1 ? 7 : .9); beam.material.opacity = Math.max(.3,1-prize.t*.7); if (code[1] === "3" && Math.random() < dt*9) scraps(1,4.6,["#ffc23d","#fff3b0"],.35); }
      rays.rotation.z += dt*(prize ? .35 : .08); rays.material.opacity = prize ? Math.min(.6,.16+prize.t) : .16;
      for (const f of fly) { f.vy -= 16*dt; f.o.position.x += f.vx*dt; f.o.position.y += f.vy*dt; f.o.position.z += f.vz*dt; f.o.rotation.x += f.r*dt; f.o.rotation.z += f.r*dt*.7; if (f.o.position.y < -8) f.o.visible = false; }
      for (const m of paper) if (m.visible) { const v = m.v; v.l -= dt; v.y -= 9*dt; v.x *= 1-dt; v.y *= 1-dt*.8; m.position.x += v.x*dt; m.position.y += v.y*dt; m.position.z += v.z*dt; m.rotation.x += v.r*dt; m.rotation.y += v.r*dt*.8; if (v.l < 0 || m.position.y < -6) m.visible = false; }
      const by = BEND.y.value; BEND.x.value = 0; BEND.y.value = 0; ren.render(sc,cam); BEND.x.value = bx; BEND.y.value = by;
    }
  };
})();

/* ---------- garage pictures, taken once ---------- */
const Snaps = (() => { let pics = null, forCol = -1; return col => {
  if (pics && forCol === col) return pics; forCol = col; pics = {}; const r = new T3.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setSize(220,190); const s = new T3.Scene(), c = new T3.PerspectiveCamera(32,220/190,.1,50), by = BEND.y.value, bx = BEND.x.value; s.add(new T3.HemisphereLight("#ffffff","#6a7ca8",.9)); const l = new T3.DirectionalLight("#fff0d8",.7); l.position.set(-4,7,6); s.add(l); BEND.x.value = BEND.y.value = 0;
  for (const k in ITEMS) { const o = showpiece(k,col); o.rotation.y = Math.PI*.8; s.add(o); c.position.set(0,2.6,8.4); c.lookAt(0,1.75,0); r.render(s,c); pics[k] = r.domElement.toDataURL(); s.remove(o); }
  BEND.x.value = bx; BEND.y.value = by; r.dispose(); r.forceContextLoss(); return pics; }; })();
