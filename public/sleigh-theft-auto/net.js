// How players reach each other: browser to browser, through an invite link. There is no game server.
// PeerJS introduces the browsers to each other, then the game data goes directly between them.
// One player's browser is the hub and passes messages on. If they leave, another player takes over.
// The rest of the game only uses the object returned at the bottom.
const Net = (() => {
  const CODE = /^[a-z0-9]{8}$/, SEATS_MAX = 6, PREFIX = "sleigh-theft-auto-";
  const rnd = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");
  const me = rnd(16), clock = () => Date.now();
  let code = new URLSearchParams(location.hash.slice(1)).get("room"); if (!CODE.test(code || "")) code = null;
  let peer = null, hub = null, isHub = false, status = "solo", mine = {}, solo = false, full = false, heard = () => {}, turn = 0, lastHub = 0, retry = 0, dirty = false;
  const others = {}, conns = {}, gone = new Set(); // others: id -> their latest state. conns: id -> open connection, when this browser is the hub
  const ok = c => c && c.open, put = (c, m) => { try { if (ok(c)) c.send(m); } catch (e) {} };
  const all = (m, skip) => { for (const id in conns) if (id !== skip) put(conns[id], m); };
  const drop = id => { delete others[id]; if (conns[id]) { const c = conns[id]; delete conns[id]; setTimeout(() => c.close(), 300); } if (isHub) all({ left: id }); };
  const sane = p => p && typeof p === "object" && !Array.isArray(p) && JSON.stringify(p).length < 6000;

  function reset(){ turn++; if (peer) peer.destroy(); peer = hub = null; isHub = false; for (const id in conns) delete conns[id]; }
  function again(ms){ status = "wait"; clearTimeout(retry); retry = setTimeout(connect, ms + Math.random()*700); }
  function connect(){ // join whoever holds the room, or hold it if nobody does
    if (!code || full || gone.has(me)) return; reset(); status = "wait"; const t = turn, mineNow = () => t === turn;
    peer = new Peer(undefined, window.STA_PEER || {});
    peer.on("open", () => { if (!mineNow()) return; const c = hub = peer.connect(PREFIX+code, { reliable: true, serialization: "json" });
      const slow = setTimeout(() => { if (mineNow() && !ok(c)) again(500); }, 12000);
      c.on("open", () => { if (!mineNow()) return; clearTimeout(slow); lastHub = clock(); status = "live"; put(c,{ hi: me, p: mine }); });
      c.on("data", m => { if (mineNow()) fromHub(m); });
      c.on("close", () => { clearTimeout(slow); if (mineNow() && !full && !gone.has(me)) again(200); }); });
    peer.on("disconnected", () => { if (mineNow() && ok(hub)) return; if (mineNow()) again(3000); });
    peer.on("error", e => { if (!mineNow() || ok(hub)) return; if (e.type === "peer-unavailable") hold(); else again(3000); });
  }
  function hold(){
    reset(); const t = turn, mineNow = () => t === turn;
    peer = new Peer(PREFIX+code, window.STA_PEER || {});
    peer.on("open", () => { if (!mineNow()) return; isHub = true; status = "live"; setTimeout(() => { if (mineNow()) for (const id in others) if (!conns[id]) drop(id); }, 6000); }); // whoever has not followed by then has gone
    peer.on("connection", c => { if (!mineNow()) return; let id = null;
      c.on("data", m => { if (!mineNow() || !m || typeof m !== "object") return;
        if (!id) { if (typeof m.hi !== "string" || !/^[a-z0-9]{16}$/.test(m.hi) || m.hi === me) { c.close(); return; }
          if (gone.has(m.hi)) { put(c,{ boot: m.hi }); setTimeout(() => c.close(),300); return; }
          if (!conns[m.hi] && Object.keys(conns).length >= SEATS_MAX-1) { put(c,{ full: 1 }); setTimeout(() => c.close(),300); return; }
          id = m.hi; conns[id] = c; put(c,{ room: { ...others, [me]: mine } }); }
        if (conns[id] !== c) return; c.at = clock(); if (sane(m.p)) { others[id] = m.p; all({ id, p: m.p }, id); } });
      c.on("close", () => { if (mineNow() && id && conns[id] === c) drop(id); }); });
    peer.on("disconnected", () => { if (mineNow()) setTimeout(() => { if (mineNow() && peer.disconnected && !peer.destroyed) peer.reconnect(); }, 2000); }); // people already here stay connected
    peer.on("error", e => { if (!mineNow()) return; if (e.type === "unavailable-id") again(600); else if (!isHub) again(3000); });
  }
  function fromHub(m){
    if (!m || typeof m !== "object") return; lastHub = clock();
    if (m.room && typeof m.room === "object") { for (const id in others) if (!(id in m.room)) delete others[id]; for (const id in m.room) if (id !== me && sane(m.room[id])) others[id] = m.room[id]; }
    if (typeof m.id === "string" && m.id !== me && sane(m.p)) others[m.id] = m.p;
    if (typeof m.left === "string") delete others[m.left];
    if (typeof m.boot === "string") { gone.add(m.boot); delete others[m.boot]; if (m.boot === me) { reset(); status = "solo"; } heard(m.boot); }
    if (m.full) { full = true; reset(); status = "solo"; }
  }
  setInterval(() => { // a pulse each way, so a closed laptop is noticed quickly
    if (isHub) { all({ hb: 1 }); for (const id in conns) if (clock() - (conns[id].at || 0) > 12000) drop(id); }
    else if (ok(hub)) { put(hub,{ hb: 1 }); if (clock() - lastHub > 8000) again(100); }
  }, 1000);
  setInterval(() => { if (!dirty) return; dirty = false; if (isHub) all({ id: me, p: mine }); else put(hub,{ p: mine }); }, 40);

  const invite = document.querySelector("#invite"), label = () => { invite.textContent = code ? "Copy invite link" : "Invite friends"; };
  invite.onclick = async () => {
    if (!code) { code = rnd(8); history.replaceState(null,"","#room="+code); connect(); }
    const link = location.href; let done = false; try { await navigator.clipboard.writeText(link); done = true; } catch (e) {}
    if (done) { invite.textContent = "Link copied, now send it"; setTimeout(label,2600); } else prompt("Copy this link and send it to your friends",link);
  };
  label(); addEventListener("hashchange",() => location.reload()); addEventListener("pagehide",() => { if (peer) peer.destroy(); }); connect();

  const set = patch => { const n = { ...mine }; for (const k in patch) if (patch[k] === null) delete n[k]; else n[k] = patch[k]; mine = n; dirty = true; };
  return {
    get soloNote(){ return full ? "That game is full. You can still play solo" : "Just you and the bots. Invite friends to race together"; },
    status: () => status, id: () => me,
    send: patch => { if (!solo) set(patch); },
    peers: () => solo ? [] : Object.keys(others).filter(id => !gone.has(id)).map(id => ({ id, data: others[id] })),
    alone: yes => { if (yes && !solo) { mine = {}; dirty = true; } solo = yes; },
    owner: () => isHub, onBoot: f => { heard = f; },
    boot: id => { if (!isHub) return; gone.add(id); all({ boot: id }); drop(id); heard(id); }
  };
})();
