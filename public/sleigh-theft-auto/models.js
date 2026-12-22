// Low-poly models. Each model is merged into one vertex-coloured mesh, so it costs one draw call.
const T3 = THREE, BEND = { x: { value: 0 }, y: { value: .00075 } };
function bendable(m){
  m.onBeforeCompile = s => {
    s.uniforms.bx = BEND.x; s.uniforms.by = BEND.y;
    s.vertexShader = "uniform float bx,by;\n" + s.vertexShader.replace("#include <project_vertex>",
      "vec4 mvPosition=modelViewMatrix*vec4(transformed,1.0);float bz=mvPosition.z*mvPosition.z;mvPosition.x+=bz*bx;mvPosition.y-=bz*by;gl_Position=projectionMatrix*mvPosition;");
  };
  return m;
}
const LIT = bendable(new T3.MeshLambertMaterial({ vertexColors: true }));
const GLOW = bendable(new T3.MeshBasicMaterial({ vertexColors: true }));
const box = (x,y,z) => new T3.BoxGeometry(x,y,z), cyl = (a,b,h,n=8) => new T3.CylinderGeometry(a,b,h,n), cone = (r,h,n=7) => new T3.ConeGeometry(r,h,n), ball = (r,n=8) => new T3.SphereGeometry(r,n,Math.max(4,n*.75|0));
function merge(parts){
  const P = [], N = [], C = [], c = new T3.Color(), o = new T3.Object3D();
  for (const [g0, col, p = [0,0,0], r = [0,0,0], s = [1,1,1]] of parts) {
    const g = g0.index ? g0.toNonIndexed() : g0.clone();
    o.position.set(...p); o.rotation.set(...r); o.scale.set(...(s.length ? s : [s,s,s])); o.updateMatrix();
    g.applyMatrix4(o.matrix); g.computeVertexNormals(); c.set(col);
    const a = g.attributes; for (let i = 0; i < a.position.count; i++) C.push(c.r, c.g, c.b);
    P.push(...a.position.array); N.push(...a.normal.array);
  }
  const G = new T3.BufferGeometry();
  G.setAttribute("position", new T3.Float32BufferAttribute(P,3)); G.setAttribute("normal", new T3.Float32BufferAttribute(N,3)); G.setAttribute("color", new T3.Float32BufferAttribute(C,3));
  return G;
}
function mesh(g, m = LIT){ const x = new T3.Mesh(g, m); x.frustumCulled = false; return x; }
const H = Math.PI / 2;

function sleighGeo(col, dark, grump){
  const sh = new T3.Shape(); // side view: x is forwards
  sh.moveTo(-1.5,.5); sh.lineTo(1.0,.5); sh.quadraticCurveTo(1.75,.55,1.7,1.35); sh.quadraticCurveTo(1.25,1.0,.6,1.05); sh.lineTo(-.5,1.05); sh.quadraticCurveTo(-1.1,1.15,-1.5,2.0); sh.quadraticCurveTo(-1.95,1.9,-1.8,1.2); sh.closePath();
  const body = new T3.ExtrudeGeometry(sh, { depth: 1.5, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 1, curveSegments: 6 });
  const rn = new T3.TubeGeometry(new T3.CatmullRomCurve3([[-1.8,.12],[0,.08],[1.5,.1],[2.05,.4],[1.9,.8]].map(([x,y]) => new T3.Vector3(x,y,0))), 14, .07, 5);
  const skin = grump ? "#7fae2a" : "#f0b48c", suit = grump ? "#6b9a1f" : "#d8263f", trim = grump ? "#8fc036" : "#ffffff";
  const f = [0, H, 0], gold = grump ? "#7d8794" : "#ffc845";
  const p = [
    [body, col, [-.75,0,0], f], [rn, gold, [-.7,0,0], f], [rn, gold, [.7,0,0], f],
    [box(1.75,.1,.12), gold, [0,2.0,1.62]], [box(.86,.36,.08), "#ffffff", [0,1.02,1.93]], [box(.66,.07,.1), "#1c2233", [0,1.08,1.94]], [box(.5,.06,.1), "#1c2233", [0,.95,1.94]], [box(.22,.2,.1), "#ff2036", [-.66,1.05,1.92]], [box(.22,.2,.1), "#ff2036", [.66,1.05,1.92]], [box(1.72,.12,2.0), dark, [0,.66,.1]],
    [cyl(.05,.05,.45,5), gold, [-.7,.32,.8]], [cyl(.05,.05,.45,5), gold, [.7,.32,.8]], [cyl(.05,.05,.45,5), gold, [-.7,.32,-.7]], [cyl(.05,.05,.45,5), gold, [.7,.32,-.7]],
    // driver
    [ball(.55,9), suit, [0,1.6,-.15], [0,0,0], [1,1.1,.9]], [ball(.36,9), skin, [0,2.42,-.18]],
    [cyl(.4,.42,.16,10), "#ffffff", [0,2.62,-.18]], [cone(.37,.75,9), grump ? "#c81f38" : suit, [0,3.02,-.1], [.35,0,0]], [ball(.14,6), "#ffffff", [0,3.32,.12]],
    [box(.2,.2,.8), suit, [-.52,1.75,-.6], [.2,.15,0]], [box(.2,.2,.8), suit, [.52,1.75,-.6], [.2,-.15,0]], [ball(.14,6), trim, [-.46,1.85,-1.02]], [ball(.14,6), trim, [.46,1.85,-1.02]],
    // sack and loot, seen from behind
    [ball(.78,9), grump ? "#3b2b22" : "#8a5a34", [0,1.55,.98], [0,0,0], [1,1,.75]], [cyl(.18,.34,.35,7), grump ? "#3b2b22" : "#8a5a34", [0,2.3,.95]], [cyl(.24,.24,.09,7), gold, [0,2.2,.95]],
    [box(.42,.42,.42), "#35b6ff", [.5,2.1,.8], [.2,.5,.3]], [box(.1,.44,.44), "#ffffff", [.5,2.1,.8], [.2,.5,.3]],
    [box(.36,.36,.36), "#ffc23d", [-.5,2.1,.9], [.4,.2,.1]], [box(.08,.38,.38), "#e5304b", [-.5,2.1,.9], [.4,.2,.1]]
  ];
  if (!grump) p.push([ball(.3,7), "#ffffff", [0,2.24,-.42], [0,0,0], [1,1.1,.7]]);
  else p.push([box(.18,.06,.05), "#2a3d08", [-.15,2.56,-.52], [0,0,-.4]], [box(.18,.06,.05), "#2a3d08", [.15,2.56,-.52], [0,0,.4]], [ball(.07,5), "#ffe04a", [-.13,2.47,-.5]], [ball(.07,5), "#ffe04a", [.13,2.47,-.5]]);
  return merge(p);
}
const CROWN = merge([[cyl(.42,.36,.24,8), "#ffc845"], ...[0,1,2,3,4].map(i => [cone(.13,.34,4), "#ffc845", [Math.sin(i*1.2566)*.35,.26,Math.cos(i*1.2566)*.35]]), ...[0,1,2,3,4].map(i => [ball(.07,5), "#e5304b", [Math.sin(i*1.2566)*.38,0,Math.cos(i*1.2566)*.38]])]);
const SHIELD = new T3.MeshBasicMaterial({ color: "#9fe4ff", transparent: true, opacity: .22, depthWrite: false }); bendable(SHIELD);
const gift = (a,b) => merge([[box(.95,.8,.95), a, [0,.4,0]], [box(1.05,.2,1.05), a, [0,.84,0]], [box(.2,.97,1.08), b, [0,.5,0]], [box(1.08,.97,.2), b, [0,.5,0]], [ball(.17,6), b, [-.18,1.05,0], [0,0,.5], [1.4,.7,.7]], [ball(.17,6), b, [.18,1.05,0], [0,0,-.5], [1.4,.7,.7]]]);
const GIFTS = [gift("#e5304b","#ffe9b0"), gift("#35b6ff","#ffffff"), gift("#ffc23d","#e5304b"), gift("#b35cff","#ffe9b0"), (() => { const g = gift("#ffb400","#fff3b0"); g.scale(1.45,1.45,1.45); return g; })()];
const CRACKER = merge([[cyl(.36,.36,1.3,10), "#ffc23d", [0,0,0], [0,0,H]], [cyl(.38,.38,.18,10), "#e5304b", [-.45,0,0], [0,0,H]], [cyl(.38,.38,.18,10), "#e5304b", [.45,0,0], [0,0,H]],
  [cone(.46,.75,10), "#e5304b", [-1.0,0,0], [0,0,-H]], [cone(.46,.75,10), "#e5304b", [1.0,0,0], [0,0,H]], [ball(.22,5), "#ffffff", [0,0,.3]], [ball(.22,5), "#ffffff", [0,0,-.3]]]);
const OBST = [
  merge([[ball(1.15,10), "#f4faff", [0,.95,0]], [ball(.8,10), "#ffffff", [0,2.35,0]], [cone(.13,.6,6), "#ff8b2b", [0,2.4,.95], [H,0,0]], [ball(.09,5), "#1c2233", [-.27,2.62,.7]], [ball(.09,5), "#1c2233", [.27,2.62,.7]], [cyl(.75,.75,.1,10), "#1c2233", [0,3.0,0]], [cyl(.48,.52,.7,10), "#1c2233", [0,3.38,0]], [cyl(.54,.54,.16,10), "#e5304b", [0,3.12,0]], [new T3.TorusGeometry(.62,.16,5,10), "#e5304b", [0,1.8,0], [H,0,0]]]),
  merge([[box(2.1,2.3,1.6), "#a8442f", [0,1.15,0]], ...[.35,.95,1.55].map(y => [box(2.16,.07,1.66), "#e2a78f", [0,y,0]]), [box(2.5,.35,2), "#7c2f20", [0,2.4,0]], [box(2.45,.3,1.95), "#ffffff", [0,2.7,0]], [cyl(.35,.42,.7,8), "#d97b4a", [-.5,3.1,0]], [cyl(.35,.42,.7,8), "#d97b4a", [.5,3.1,0]]]),
  merge([[ball(1.35,10), "#5b2f1c", [0,1.2,0]], [new T3.SphereGeometry(1.4,10,5,0,Math.PI*2,0,1.15), "#fff6e2", [0,1.25,0]], [ball(.2,6), "#e5304b", [-.15,2.75,0]], [ball(.2,6), "#e5304b", [.18,2.72,.1]], [cone(.22,.6,4), "#2f9a4b", [.45,2.75,0], [0,0,-1.2]], [cone(.22,.6,4), "#2f9a4b", [-.45,2.75,0], [0,0,1.2]], ...[[.8,.9,1],[-.7,.6,1.1],[.1,.5,1.3]].map(p => [ball(.12,5), "#2b130a", p])]),
  merge([[new T3.IcosahedronGeometry(1.35), "#dff1ff", [0,1.2,0]]])
];
const tree = (a,b) => merge([[cyl(.3,.4,1.2,6), "#5e3a22", [0,.6,0]], [cone(2.1,2.8,8), a, [0,2.2,0]], [cone(1.65,2.4,8), a, [0,3.7,0]], [cone(1.15,2.1,8), a, [0,5.1,0]], [cone(1.2,1.0,8), b, [0,5.75,0]], [cone(1.5,.5,8), b, [0,4.3,0], [0,.3,0], [.9,1,.9]]]);
const TREES = [tree("#1f7a4d","#f2faff"), tree("#175f45","#e2f1ff")];
const LIGHTTREE = merge([[cyl(.3,.4,1.2,6), "#5e3a22", [0,.6,0]], [cone(2.4,3,9), "#1f7a4d", [0,2.3,0]], [cone(1.8,2.6,9), "#238a56", [0,4,0]], [cone(1.2,2.2,9), "#2b9c62", [0,5.6,0]], [new T3.OctahedronGeometry(.55), "#ffd75e", [0,7.0,0]],
  ...Array.from({length:22},(_,i) => { const a=i*2.4,y=1.3+i*.24,r=2.35-i*.1; return [ball(.17,5), ["#ff4d64","#ffd75e","#5cc8ff","#ffffff"][i%4], [Math.cos(a)*r,y,Math.sin(a)*r]]; })]);
const house = (w,h,wall,roof) => { const rf = new T3.CylinderGeometry(.01, w*.76, h*.65, 4, 1), p = [[box(w,h,6), wall, [0,h/2,0]], [rf, roof, [0,h+h*.32,0], [0,Math.PI/4,0], [1,1,6.4/w]], [box(1,1.8,.8), "#8c3a2a", [w*.25,h+h*.5,1]], [box(1.2,.3,1), "#ffffff", [w*.25,h+h*.5+1,1]]]; return merge(p); };
const windows = (w,h) => { const p = []; for (let y = 1.7; y < h - .6; y += 2.3) for (const z of [-1.9,0,1.9]) p.push([box(.1,1.15,.95), "#ffd27a", [w/2+.03,y,z]], [box(.1,1.15,.95), "#ffd27a", [-w/2-.03,y,z]]); for (let x = -w/2+1.2; x < w/2-.5; x += 1.9) for (let y = 1.7; y < h-.6; y += 2.3) p.push([box(.95,1.15,.1), "#ffd27a", [x,y,3.03]]); return merge(p); };
const HOUSES = [[6,5,"#c4573f"],[5,7.4,"#4a6d9c"],[6.5,5.2,"#d9a441"],[5,9.6,"#8d4a6b"]].map(([w,h,c]) => [house(w,h,c,"#f2f8ff"), windows(w,h)]);
const CANE = merge([...Array.from({length:7},(_,i) => [cyl(.35,.35,.8,8), i%2 ? "#ffffff" : "#e5304b", [0,.4+i*.8,0]]), ...Array.from({length:6},(_,i) => { const a = i/5*Math.PI; return [cyl(.35,.35,.85,8), i%2 ? "#e5304b" : "#ffffff", [1.1-Math.cos(a)*1.1,5.7+Math.sin(a)*1.1,0], [0,0,-a]]; })]);
const LAMP = [merge([[cyl(.09,.14,4.4,6), "#20304a", [0,2.2,0]], [cyl(.4,.2,.12,6), "#20304a", [0,4.4,0]], [cone(.45,.4,6), "#20304a", [0,5.35,0]], [cone(.3,.2,6), "#ffffff", [0,5.55,0]]]), merge([[cyl(.32,.2,.75,6), "#ffe3a0", [0,4.82,0]]])];
const BULBS = merge(Array.from({length:21},(_,i) => { const u = i/20*2-1; return [ball(.2,5), ["#ff4d64","#ffd75e","#5cc8ff","#7be38b","#ffffff"][i%5], [u*10.5,7.6+u*u*2.4,0]]; }));
const WIRE = merge([...[-10.5,10.5].map(x => [cyl(.12,.16,10.2,6), "#20304a", [x,5.1,0]]), ...Array.from({length:20},(_,i) => { const a=i/20*2-1,b=(i+1)/20*2-1,y=u=>7.75+u*u*2.4; const dx=(b-a)*10.5,dy=y(b)-y(a); return [box(Math.hypot(dx,dy),.05,.05), "#20304a", [(a+b)/2*10.5,(y(a)+y(b))/2,0], [0,0,Math.atan2(dy,dx)]]; })]);
