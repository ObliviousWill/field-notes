// Everything is synthesised, so there are no sound files. All tunes are out of copyright.
const Sound = (() => {
  let ac, out, mus, noise, on = true, next = 0, step = 0, song = 0, fast = 1, playing = false;
  const f = m => 440 * 2 ** ((m - 69) / 12);
  // [midi note, length in quavers]
  const S = [
    [[64,2],[64,2],[64,4],[64,2],[64,2],[64,4],[64,2],[67,2],[60,3],[62,1],[64,8],[65,2],[65,2],[65,3],[65,1],[65,2],[64,2],[64,2],[64,1],[64,1],[64,2],[62,2],[62,2],[64,2],[62,4],[67,4],
     [64,2],[64,2],[64,4],[64,2],[64,2],[64,4],[64,2],[67,2],[60,3],[62,1],[64,8],[65,2],[65,2],[65,3],[65,1],[65,2],[64,2],[64,2],[64,1],[64,1],[67,2],[67,2],[65,2],[62,2],[60,8]],
    [[67,3],[65,1],[64,2],[62,2],[60,2],[62,2],[64,2],[60,2],[62,1],[64,1],[65,1],[62,1],[64,3],[62,1],[60,2],[59,2],[60,4],
     [67,3],[65,1],[64,2],[62,2],[60,2],[62,2],[64,2],[60,2],[62,1],[64,1],[65,1],[62,1],[64,3],[62,1],[60,2],[59,2],[60,4],
     [62,3],[64,1],[65,2],[62,2],[64,3],[65,1],[67,2],[62,2],[64,1],[66,1],[67,2],[69,1],[71,1],[72,2],[71,2],[69,2],[67,4],
     [67,3],[65,1],[64,2],[62,2],[60,2],[62,2],[64,2],[60,2],[69,1],[69,1],[69,1],[69,1],[67,3],[65,1],[64,2],[62,2],[60,4]],
    [[72,2],[71,1],[72,1],[69,2],[72,2],[71,1],[72,1],[69,2],[72,2],[71,1],[72,1],[69,2],[72,2],[71,1],[72,1],[69,2],
     [76,2],[74,1],[76,1],[72,2],[76,2],[74,1],[76,1],[72,2],[69,2],[67,1],[69,1],[65,2],[64,2],[64,1],[64,1],[69,2]]
  ];
  const BASS = [[48,48,48,48,48,48,48,48,53,53,48,48,50,50,55,55],[48,48,55,55,48,48,55,48],[45,45,41,41,38,38,40,45]];
  let line = [], len = 0;
  function load(i){ song = i; line = []; let t = 0; for (const [n,l] of S[i]) { line[t] = [n,l]; t += l; } len = t; step = 0; }
  function start(){
    if (ac) { ac.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A(); out = ac.createGain(); out.gain.value = on ? .8 : 0; out.connect(ac.destination);
    const comp = ac.createDynamicsCompressor(); comp.connect(out); out.in = comp;
    mus = ac.createGain(); mus.gain.value = .3; mus.connect(comp);
    noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    load(0); setInterval(tick, 60);
  }
  function tone(m, t, dur, type, vol, to, dest){
    if (!ac) return; const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f(m), t); if (to) o.frequency.exponentialRampToValueAtTime(f(to), t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g); g.connect(dest || out.in); o.start(t); o.stop(t + dur + .02);
  }
  function hiss(t, dur, freq, vol, type, dest){
    if (!ac) return; const s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; s.loop = true; b.type = type || "bandpass"; b.frequency.value = freq; b.Q.value = 1.2;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(b); b.connect(g); g.connect(dest || out.in); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  function tick(){
    if (!playing || ac.state !== "running") return;
    if (next < ac.currentTime) next = ac.currentTime + .05;
    while (next < ac.currentTime + .18) {
      const q = .148 / fast, n = line[step % len];
      if (n) { tone(n[0] + 12, next, Math.min(.5, n[1] * q * 1.1), "triangle", .5, 0, mus); tone(n[0] + 24, next, .16, "sine", .22, 0, mus); tone(n[0], next, n[1] * q * .8, "square", .07, 0, mus); }
      if (step % 2 === 0) { hiss(next, .07, 7600, .22, "highpass", mus); const b = BASS[song], r = b[(step >> 2) % b.length]; tone(step % 4 ? r + 12 : r, next, .17, "triangle", .55, 0, mus); }
      else hiss(next, .03, 9000, .1, "highpass", mus);
      if (step % 4 === 0) tone(50, next, .12, "sine", .8, 26, mus);
      if (step % 8 === 4) hiss(next, .11, 1900, .4, "bandpass", mus);
      step++; next += q;
    }
  }
  const now = () => ac ? ac.currentTime : 0;
  const fx = {
    pick(n){ const t = now(); tone(84 + (n % 6) * 2, t, .12, "triangle", .28); tone(91 + (n % 6) * 2, t + .05, .14, "sine", .2); },
    boost(){ const t = now(); hiss(t, .7, 900, .5); tone(45, t, .6, "sawtooth", .14, 74); },
    crash(){ const t = now(); hiss(t, .35, 420, .9, "lowpass"); tone(50, t, .3, "square", .2, 28); },
    steal(){ const t = now(); [72,76,79,84].forEach((m,i) => tone(m, t + i * .055, .16, "square", .13)); hiss(t, .12, 3000, .4); },
    robbed(){ const t = now(); [70,66,61].forEach((m,i) => tone(m, t + i * .1, .2, "sawtooth", .13)); },
    lane(){ tone(74, now(), .06, "square", .08); },
    ask(){ const t = now(); tone(79, t, .3, "sine", .3); tone(84, t + .13, .4, "sine", .3); },
    right(){ const t = now(); [72,76,79,84,88].forEach((m,i) => tone(m, t + i * .07, .35, "triangle", .3)); },
    wrong(){ const t = now(); tone(52, t, .3, "sawtooth", .2, 46); tone(48, t + .22, .5, "sawtooth", .2, 38); hiss(t, .3, 500, .6, "lowpass"); },
    beep(hi){ tone(hi ? 88 : 76, now(), hi ? .5 : .15, "square", .16); },
    grump(){ const t = now(); [0,.2,.38,.54,.68].forEach((d,i) => tone(46 - i * 1.5, t + d, .16, "sawtooth", .26, 40 - i)); },
    cracker(){ const t = now(); hiss(t, .15, 1500, 1); [79,86,91].forEach((m,i) => tone(m, t + .08 + i * .06, .2, "triangle", .22)); },
    tier(n){ const t = now(); [0,4,7,12].forEach((d,i) => tone(66 + n*4 + d, t + i*.045, .2, "square", .14)); },
    bank(){ const t = now(); [84,88,91,96,100,103].forEach((m,i) => { tone(m, t + i*.05, .3, "triangle", .3); hiss(t + i*.05, .05, 6000, .3, "highpass"); }); tone(48, t, .4, "sine", .6, 36); },
    rip(){ const t = now(); hiss(t, .22, 2600, 1); hiss(t + .07, .2, 4200, .8); tone(60, t, .12, "triangle", .3, 72); },
    reveal(T){ const t = now(); hiss(t, .4, 1200, 1); tone(36, t, .5, "sine", .9, 24); const n = [[72,76,79],[72,76,79,84],[69,73,76,81,85,88],[60,64,67,72,76,79,84,88,91,96]][T]; n.forEach((m,i) => { tone(m, t + .1 + i*.07, T === 3 ? .7 : .35, "triangle", .3); if (T > 1) tone(m - 12, t + .1 + i*.07, .4, "square", .1); }); if (T === 3) [72,76,79,84].forEach(m => tone(m, t + .95, 1.4, "sawtooth", .1)); },
    win(){ const t = now(); [60,64,67,72,67,72,76,79].forEach((m,i) => { tone(m, t + i * .11, .3, "square", .13); tone(m + 12, t + i * .11, .4, "triangle", .2); }); }
  };
  for (const k in fx) { const g = fx[k]; fx[k] = (...a) => { if (ac && on) try { g(...a); } catch (e) {} }; }
  return { start, fx, music(p, s, sp){ if (!ac) return; if (s !== undefined && s !== song) load(s); fast = sp || 1; playing = p; },
    toggle(){ on = !on; if (out) out.gain.value = on ? .8 : 0; return on; } };
})();
