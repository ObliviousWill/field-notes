/* The team board: a pitch you can read at a glance, used for picking your side and for substitutions.
   Pick up any player and the pitch lights up: green where he belongs, amber where he copes, dim where he won't. */
(function () {
const E = window.Engine, W = window.World, esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const legs = v => v < 60 ? '#ff7d85' : v < 78 ? '#ffd23e' : '#8df0ae', rc = v => v >= 15.5 ? 'r4' : v >= 13.5 ? 'r3' : v >= 11.5 ? 'r2' : v >= 9.5 ? 'r1' : '';
const suit = (p, pos) => W.posf(p, pos) === 1 ? 2 : W.posf(p, pos) > .9 ? 1 : 0; // 2 natural, 1 copes, 0 lost
const LINES = '<svg class="l" viewBox="0 0 68 84" fill="none" stroke="rgba(255,255,255,.65)" stroke-width=".4" preserveAspectRatio="none" aria-hidden="true"><path d="M2 2H66V82H2Z M2 42H66 M14 2V13H54V2 M14 82V71H54V82 M25 2V6H43V2 M25 82V78H43V82"/><circle cx="34" cy="42" r="8"/></svg>';
// laid out by hand, in the same order as the engine's formations, so no name ever covers another man
const LAY = { '4-3-3': [[50, 91], [86, 66], [64, 71], [36, 71], [14, 66], [50, 51], [74, 40], [26, 40], [84, 18], [50, 11], [16, 18]], '4-2-3-1': [[50, 91], [87, 64], [64, 71], [36, 71], [13, 64], [66, 49], [34, 49], [86, 29], [50, 32], [14, 29], [50, 11]], '4-4-2': [[50, 91], [86, 66], [64, 71], [36, 71], [14, 66], [87, 38], [63, 44], [37, 44], [13, 38], [64, 12], [36, 12]], '3-5-2': [[50, 91], [78, 69], [50, 70], [22, 69], [88, 45], [50, 49], [70, 33], [30, 33], [12, 45], [64, 11], [36, 11]], '3-4-3': [[50, 91], [78, 69], [50, 70], [22, 69], [88, 44], [63, 46], [37, 46], [12, 44], [82, 18], [50, 11], [18, 18]] };
const spot = (form, i) => `left:${LAY[form][i][0]}%;top:${LAY[form][i][1]}%`;
/* rows: one per slot, {p: world player, name, f: legs, job, rt, sel}; held: the player picked up, or null */
function pitch(form, rows, held, heldSlot) {
  return `<div class="pitch ${held ? 'held' : ''}">${LINES}${E.FORMATIONS[form].map((s, i) => { const q = rows[i], pos = s[0]; if (!q) return `<button class="tk gone ${held ? 'g' + suit(held, pos) : ''}" ${held ? `data-slot="${i}"` : 'disabled'} style="${spot(form, i)}"><i class="ps">${pos}</i><b class="nm">Nobody</b></button>`; const fit = q.p ? suit(q.p, pos) : 0, v = q.p ? W.fitAt(q.p, pos) : 0, g = held && i !== heldSlot ? suit(held, pos) : -1;
    return `<button class="tk ${i === heldSlot ? 'sel' : ''} ${g >= 0 ? 'g' + g : ''}" data-slot="${i}" style="${spot(form, i)}" aria-label="${W.POSN[pos]}: ${q.p ? esc(q.p.n) + ', ' + Math.round(v) + ' out of 20 here' : 'empty'}"><i class="ps f${fit}">${pos}</i><span class="rt ${rc(v)}">${q.p ? Math.round(v) : '?'}</span><b class="nm">${esc(q.name)}</b><span class="e"><i style="width:${q.f || 0}%;background:${legs(q.f || 0)}"></i></span>${q.job ? `<i class="du">${q.job > 0 ? '▲' : '▼'}</i>` : ''}${q.rt ? `<i class="mr">${q.rt}</i>` : ''}</button>`; }).join('')}</div>`;
}
const pills = (p, pos) => W.plays(p).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([q, k]) => `<i class="ps f${k} ${q === pos ? 'on' : ''}">${q}</i>`).join('');
/* a card per spare player; pos: the slot being filled, so the number is how good he would be there */
function card(p, o = {}) {
  const v = o.pos ? W.fitAt(p, o.pos) : W.ovr(p), a = W.about(p), k = o.pos ? suit(p, o.pos) : 2;
  return `<button class="cd ${o.sel ? 'sel' : ''} ${o.pos && !k ? 'poor' : ''}" data-man="${p.i}" ${o.off ? 'disabled' : ''}>${window.portrait('player', { name: p.n, look: W.LOOK[p.k], id: p.i, c: W.club(p.c) }, p.m, 44)}<span class="ct"><b>${W.flag(p.na, 18)} ${esc(W.lastName(p))}</b><small>${esc(a.type)}${o.note ? ', ' + o.note : ''}</small><span class="pr">${pills(p, o.pos)}</span></span><span class="cr"><span class="rt ${rc(v)}">${Math.round(v)}</span><span class="e"><i style="width:${o.f == null ? p.f : o.f}%;background:${legs(o.f == null ? p.f : o.f)}"></i></span></span></button>`;
}
/* where he can play, as a tiny pitch */
const MAP = { GK: [34, 78], RB: [58, 62], CB: [34, 64], LB: [10, 62], DM: [34, 50], CM: [34, 38], AM: [34, 26], RW: [58, 22], LW: [10, 22], ST: [34, 10] };
const map = p => `<svg class="mp" viewBox="0 0 68 86" role="img" aria-label="Plays ${W.plays(p).map(x => W.POSN[x[0]]).join(', ')}"><rect width="68" height="86" rx="5" fill="#2f7a3d"/><path d="M2 2H66V84H2Z M2 43H66" fill="none" stroke="rgba(255,255,255,.4)"/>${Object.entries(MAP).map(([q, [x, y]]) => { const k = p.p === q ? 2 : W.posf(p, q) > .9 ? 1 : 0; return k ? `<circle cx="${x}" cy="${y}" r="${k === 2 ? 9 : 7}" fill="${k === 2 ? '#8df0ae' : '#ffd23e'}" stroke="#14141a" stroke-width="1.6"/><text x="${x}" y="${y + 3}" text-anchor="middle" font-size="8.5" font-weight="800" font-family="Barlow Condensed,Arial" fill="#14141a">${q}</text>` : `<circle cx="${x}" cy="${y}" r="2.4" fill="rgba(255,255,255,.28)"/>`; }).join('')}</svg>`;
window.Board = { pitch, card, map, suit, legs, rc, pills };
})();
