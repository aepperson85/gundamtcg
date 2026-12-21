/* GunStats: per-deck statistics, peer benchmarks, and "how do similar decks differ" analysis.
   Pure functions over cards.json and a deck's card list, so every page can reuse them.
   A deck is passed as a Map(id -> qty) or an array of {id, qty}. */
(function () {
  const norm = s => (s || '').toLowerCase().trim();
  const num = v => { const n = parseInt(v, 10); return isNaN(n) ? null : n; };
  const toMap = d => {
    if (d instanceof Map) return d;
    const m = new Map();
    for (const e of (d.cards || d)) m.set(e.id, (m.get(e.id) || 0) + (e.qty || 1));
    return m;
  };
  // cards.json stores multi-trait cards as one string "(A) (B)" collapsed to "A) (B"
  const traitsOf = c => (c.traits || []).flatMap(t => String(t).split(') (')).map(t => t.trim()).filter(Boolean);

  function pairs(a, b) {
    if (a.type === b.type) return false;
    const av = norm(a.link_value), bv = norm(b.link_value);
    if (av && av === norm(b.name)) return true;
    if (bv && bv === norm(a.name)) return true;
    if (a.link_type === 'Trait' && av && traitsOf(b).some(t => norm(t) === av)) return true;
    if (b.link_type === 'Trait' && bv && traitsOf(a).some(t => norm(t) === bv)) return true;
    return false;
  }

  // Each stat: key, label, group, hint. "better" is left out on purpose: we describe, we do not grade.
  const DIMENSIONS = [
    { key: 'units',        label: 'Units',               group: 'Makeup' },
    { key: 'pilots',       label: 'Pilots',              group: 'Makeup' },
    { key: 'commands',     label: 'Commands',            group: 'Makeup' },
    { key: 'bases',        label: 'Bases',               group: 'Makeup' },
    { key: 'unique',       label: 'Different cards',     group: 'Makeup', hint: 'Fewer means more playsets and more consistency' },
    { key: 'fourOfs',      label: 'Full playsets (4x)',  group: 'Makeup' },
    { key: 'avgLevel',     label: 'Avg Unit level',      group: 'Curve', dec: 2 },
    { key: 'avgCost',      label: 'Avg Unit cost',       group: 'Curve', dec: 2 },
    { key: 'early',        label: 'Units Lv 1-2',        group: 'Curve' },
    { key: 'mid',          label: 'Units Lv 3-4',        group: 'Curve' },
    { key: 'late',         label: 'Units Lv 5+',         group: 'Curve' },
    { key: 'avgAP',        label: 'Avg Unit AP',         group: 'Combat', dec: 2 },
    { key: 'avgHP',        label: 'Avg Unit HP',         group: 'Combat', dec: 2 },
    { key: 'blockers',     label: 'Blocker Units',       group: 'Combat' },
    { key: 'breach',       label: 'Breach Units',        group: 'Combat' },
    { key: 'repair',       label: 'Repair Units',        group: 'Combat' },
    { key: 'burst',        label: 'Burst cards',         group: 'Combat' },
    { key: 'exMakers',     label: 'EX Resource cards',   group: 'Tempo', hint: 'Cards whose text creates an EX Resource' },
    { key: 'linkCover',    label: 'Units with a linked Pilot in deck (%)', group: 'Synergy', pct: true },
    { key: 'orphanPilots', label: 'Pilots with no matching Unit',          group: 'Synergy' },
    { key: 'traitFocus',   label: 'Top trait share (%)', group: 'Synergy', pct: true, hint: 'Share of Units and Pilots that carry the deck\'s most common trait' }
  ];

  function profile(deck, cards) {
    const map = toMap(deck);
    const p = {
      total: 0, units: 0, pilots: 0, commands: 0, bases: 0, unique: 0, fourOfs: 0,
      early: 0, mid: 0, late: 0, blockers: 0, breach: 0, repair: 0, burst: 0, exMakers: 0,
      levelCurve: new Array(9).fill(0), costCurve: new Array(8).fill(0), colors: {}, copyDist: { 1: 0, 2: 0, 3: 0, 4: 0 }
    };
    let lvS = 0, lvN = 0, coS = 0, coN = 0, apS = 0, apN = 0, hpS = 0, hpN = 0;
    const traitQ = {}; let tpQ = 0;
    const present = [];
    for (const [id, q] of map) {
      const c = cards[id]; if (!c || !q) continue;
      present.push([c, q]);
      p.total += q; p.unique++;
      if (q >= 4) p.fourOfs++;
      p.copyDist[Math.min(4, q)] = (p.copyDist[Math.min(4, q)] || 0) + 1;
      if (c.color && c.color !== '-') p.colors[c.color] = (p.colors[c.color] || 0) + q;
      const t = c.type;
      const kws = (c.keywords || []).map(k => String(k).replace(/\s+\d+$/, ''));
      if (t === 'Unit') {
        p.units += q;
        const lv = num(c.level), co = num(c.cost), ap = num(c.ap), hp = num(c.hp);
        if (lv != null) { lvS += lv * q; lvN += q; p.levelCurve[Math.min(8, Math.max(0, lv))] += q;
          if (lv <= 2) p.early += q; else if (lv <= 4) p.mid += q; else p.late += q; }
        if (co != null) { coS += co * q; coN += q; p.costCurve[Math.min(7, Math.max(0, co))] += q; }
        if (ap != null) { apS += ap * q; apN += q; }
        if (hp != null) { hpS += hp * q; hpN += q; }
        if (kws.includes('Blocker')) p.blockers += q;
        if (kws.includes('Breach')) p.breach += q;
        if (kws.includes('Repair')) p.repair += q;
      } else if (t === 'Pilot') p.pilots += q;
      else if (t === 'Command') p.commands += q;
      else if (t === 'Base') p.bases += q;
      if (kws.includes('Burst') || /【Burst】/.test(c.effect || '')) p.burst += q;
      if (/EX Resource/i.test(c.effect || '') && t !== 'Resource') p.exMakers += q;
      if (t === 'Unit' || t === 'Pilot') {
        tpQ += q;
        for (const tr of new Set(traitsOf(c))) traitQ[tr] = (traitQ[tr] || 0) + q;
      }
    }
    p.avgLevel = lvN ? lvS / lvN : 0; p.avgCost = coN ? coS / coN : 0;
    p.avgAP = apN ? apS / apN : 0; p.avgHP = hpN ? hpS / hpN : 0;
    // Link coverage: Unit copies that have at least one matching Pilot somewhere in the deck, and the reverse
    const units = present.filter(([c]) => c.type === 'Unit'), pilots = present.filter(([c]) => c.type === 'Pilot');
    let linkable = 0, linked = 0, orphan = 0;
    for (const [u, q] of units) {
      if (!u.link_value) continue;
      linkable += q;
      if (pilots.some(([pl]) => pairs(u, pl))) linked += q;
    }
    for (const [pl, q] of pilots) if (!units.some(([u]) => pairs(u, pl))) orphan += q;
    p.linkCover = linkable ? Math.round(100 * linked / linkable) : 0;
    p.linkable = linkable; p.orphanPilots = orphan;
    const top = Object.entries(traitQ).sort((a, b) => b[1] - a[1])[0];
    p.topTrait = top ? top[0] : ''; p.traitFocus = tpQ && top ? Math.round(100 * top[1] / tpQ) : 0;
    p.colorList = Object.entries(p.colors).sort((a, b) => b[1] - a[1]).map(e => e[0]);
    return p;
  }

  function quantile(sorted, q) {
    if (!sorted.length) return 0;
    const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
  }
  // Summarise one stat across a set of profiles
  function spread(profiles, key) {
    const v = profiles.map(p => p[key]).sort((a, b) => a - b);
    const mean = v.reduce((s, x) => s + x, 0) / (v.length || 1);
    const sd = Math.sqrt(v.reduce((s, x) => s + (x - mean) * (x - mean), 0) / (v.length || 1));
    return { n: v.length, min: v[0], p25: quantile(v, .25), med: quantile(v, .5), p75: quantile(v, .75), max: v[v.length - 1], mean, sd };
  }

  // Weighted Jaccard on copy counts: sum(min) / sum(max)
  function similarity(a, b) {
    const A = toMap(a), B = toMap(b);
    let mn = 0, mx = 0;
    for (const id of new Set([...A.keys(), ...B.keys()])) {
      const x = A.get(id) || 0, y = B.get(id) || 0;
      mn += Math.min(x, y); mx += Math.max(x, y);
    }
    return mx ? mn / mx : 0;
  }

  // Peers for a deck: same two colors if there are enough of them, else the nearest decks by card overlap
  function peers(map, decks, cards, opts) {
    const o = Object.assign({ minPeers: 8, nearest: 25 }, opts);
    const mine = profile(map, cards);
    const key = c => c.slice(0, 2).sort().join('/');
    const myKey = key(mine.colorList);
    const same = decks.filter(d => similarity(map, d) < 0.999 && key(profile(d, cards).colorList) === myKey);
    if (same.length >= o.minPeers) return { decks: same, basis: 'same colors (' + myKey.replace('/', ' + ') + ')' };
    const near = decks.map(d => ({ d, s: similarity(map, d) })).filter(x => x.s < 0.999).sort((a, b) => b.s - a.s).slice(0, o.nearest).map(x => x.d);
    return { decks: near, basis: 'the ' + near.length + ' most similar decks' };
  }

  // How a cluster of similar decks differs: core cards, flex cards, the stats that vary, and either/or choices
  function variants(map, decks, cards, opts) {
    const o = Object.assign({ minSim: 0.3, max: 30, minCluster: 5 }, opts);
    const scored = decks.map(d => ({ d, s: similarity(map, d) })).filter(x => x.s >= o.minSim && x.s < 0.999)
      .sort((a, b) => b.s - a.s).slice(0, o.max);
    if (scored.length < o.minCluster) return { ok: false, found: scored.length, need: o.minCluster };
    const cluster = scored.map(x => x.d);
    const n = cluster.length;
    const maps = cluster.map(toMap);
    const inc = new Map(), copies = new Map();
    maps.forEach(m => { for (const [id, q] of m) { inc.set(id, (inc.get(id) || 0) + 1); copies.set(id, (copies.get(id) || 0) + q); } });
    const rows = [...inc.entries()].map(([id, k]) => ({ id, rate: k / n, count: k, avgCopies: copies.get(id) / k, card: cards[id] })).filter(r => r.card);
    const core = rows.filter(r => r.rate >= 0.8).sort((a, b) => b.rate - a.rate);
    const flex = rows.filter(r => r.rate >= 0.2 && r.rate < 0.8).sort((a, b) => Math.abs(a.rate - .5) - Math.abs(b.rate - .5));
    const profiles = cluster.map(d => profile(d, cards));
    const mineP = profile(map, cards);
    const dims = DIMENSIONS.map(d => {
      const sp = spread(profiles, d.key);
      const scale = Math.max(Math.abs(sp.mean), d.dec ? 1 : 3);   // keep tiny averages from looking wildly variable
      return Object.assign({}, d, sp, { rel: sp.sd / scale, mine: mineP[d.key] });
    });
    // either/or choices: flex cards that rarely appear in the same list (phi coefficient < 0)
    const cand = flex.slice(0, 14);
    const either = [], pkg = [];
    for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
      let a = 0, b = 0, c = 0, dd = 0;
      for (const m of maps) { const x = m.has(cand[i].id), y = m.has(cand[j].id); if (x && y) a++; else if (x) b++; else if (y) c++; else dd++; }
      const den = Math.sqrt((a + b) * (c + dd) * (a + c) * (b + dd));
      if (!den) continue;
      const phi = (a * dd - b * c) / den;
      if (phi <= -0.4 && b >= 3 && c >= 3) either.push({ x: cand[i], y: cand[j], phi, onlyX: b, onlyY: c, both: a });
      else if (phi >= 0.6 && a >= 4) pkg.push({ x: cand[i], y: cand[j], phi, both: a });
    }
    either.sort((p, q) => p.phi - q.phi); pkg.sort((p, q) => q.phi - p.phi);
    return { ok: true, n, avgSim: scored.reduce((s, x) => s + x.s, 0) / n, core, flex, dims, either: either.slice(0, 6), pkg: pkg.slice(0, 6), cluster };
  }

  window.GunStats = { DIMENSIONS, profile, spread, similarity, peers, variants, traitsOf, pairs };
})();
