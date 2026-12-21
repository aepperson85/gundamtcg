/* My Decks: private deck storage that lives only in this browser (localStorage).
   Nothing here is ever uploaded, so saved decks are not visible to other visitors.
   Shared by the Theory page (save / edit) and the Decks page (browse). */
(function () {
  const KEY = 'guntcg-mydecks';
  const CUR = 'guntcg-mydecks-current';

  function read() {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || '[]');
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }
  function write(list) {
    try { localStorage.setItem(KEY, JSON.stringify(list)); return true; } catch (e) { return false; }
  }
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // Era of a deck = the newest GDnn set among its cards (falls back to GD01)
  function formatOf(cards) {
    let best = 0;
    for (const e of cards) {
      const m = /^GD(\d\d)-/.exec(e.id || '');
      if (m) best = Math.max(best, +m[1]);
    }
    return 'GD' + String(best || 1).padStart(2, '0');
  }

  function clean(d) {
    const cards = (d.cards || [])
      .filter(e => e && e.id && e.qty > 0)
      .map(e => ({ id: e.id, qty: Math.min(4, +e.qty || 1), name: e.name || '' }));
    return {
      id: d.id || uid(),
      name: String(d.name || 'Untitled deck').trim().slice(0, 80) || 'Untitled deck',
      notes: String(d.notes || '').slice(0, 2000),
      archetype: d.archetype || 'Custom',
      colors: d.colors || '',
      format: d.format || formatOf(cards),
      card_count: cards.reduce((s, e) => s + e.qty, 0),
      cards,
      created: d.created || new Date().toISOString(),
      updated: d.updated || new Date().toISOString(),
      mine: true
    };
  }

  const api = {
    list() { return read(); },
    get(id) { return read().find(d => d.id === id) || null; },
    // Save a deck. With an existing id it updates that deck, otherwise it creates one.
    save(deck) {
      const list = read();
      const i = deck.id ? list.findIndex(d => d.id === deck.id) : -1;
      const next = clean(Object.assign({}, i >= 0 ? list[i] : {}, deck, { updated: new Date().toISOString() }));
      if (i >= 0) list[i] = next; else list.push(next);
      return write(list) ? next : null;
    },
    remove(id) { write(read().filter(d => d.id !== id)); if (api.current() === id) api.setCurrent(null); },
    current() { try { return localStorage.getItem(CUR) || null; } catch (e) { return null; } },
    setCurrent(id) { try { id ? localStorage.setItem(CUR, id) : localStorage.removeItem(CUR); } catch (e) {} },
    exportJson() { return JSON.stringify({ app: 'guntcg', kind: 'my-decks', version: 1, decks: read() }, null, 2); },
    // Merge decks from an export file by id; the newer copy wins. Returns how many were added or updated.
    importJson(text) {
      const data = JSON.parse(text);
      const incoming = Array.isArray(data) ? data : (data.decks || []);
      const list = read();
      let n = 0;
      for (const raw of incoming) {
        const d = clean(raw);
        const i = list.findIndex(x => x.id === d.id);
        if (i < 0) { list.push(d); n++; }
        else if ((d.updated || '') > (list[i].updated || '')) { list[i] = d; n++; }
      }
      write(list);
      return n;
    }
  };
  window.GunMyDecks = api;
})();
