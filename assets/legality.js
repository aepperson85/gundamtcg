/* Shared ban list checker. Load with <script src="../assets/legality.js"></script>.
   Rules live in data/banlist.json so a list update never needs a code change. */
(function () {
  var base = new URL('../data/banlist.json', document.currentScript.src).href;
  var cached = null;

  function load() {
    if (!cached) {
      cached = fetch(base).then(function (r) {
        if (!r.ok) throw new Error('banlist.json not found');
        return r.json();
      });
    }
    return cached;
  }

  /* deck: { cards: [{ id, qty }] }  ->  { legal: bool, issues: [{ type, text, ids }] } */
  function check(deck, list) {
    var qty = {};
    (deck.cards || []).forEach(function (c) { qty[c.id] = (qty[c.id] || 0) + (c.qty || 0); });
    var issues = [];

    (list.banned || []).forEach(function (b) {
      if (qty[b.id]) issues.push({ type: 'banned', ids: [b.id], text: b.id + ' is banned' });
    });
    (list.restricted || []).forEach(function (r) {
      if (qty[r.id] > r.max) {
        issues.push({ type: 'restricted', ids: [r.id],
          text: r.id + ' runs ' + qty[r.id] + ' copies (limit ' + r.max + ')' });
      }
    });
    (list.pairs || []).forEach(function (p) {
      if (qty[p.a] && qty[p.b]) {
        issues.push({ type: 'pair', ids: [p.a, p.b], text: p.a + ' and ' + p.b + ' cannot be in the same deck' });
      }
    });
    var van = ((list.vanilla && list.vanilla.ids) || []).filter(function (id) { return qty[id]; });
    if (van.length > 1) {
      issues.push({ type: 'vanilla', ids: van,
        text: 'Several vanilla 2/2 Units together: ' + van.join(', ') + ' (only one kind is allowed)' });
    }
    return { legal: issues.length === 0, issues: issues };
  }

  window.GunLegality = { load: load, check: check };
})();
