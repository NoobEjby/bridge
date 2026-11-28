// Tilstand (single source of truth) og domæneberegninger.
import { uid, parseNum, todayISO } from './utils.js';

export let state = {
  pairs: [],
  sessions: [],
  selectedSessionId: null
};

function normalizeState(s) {
  const pairs = (s.pairs || []).map(function (p) {
    return { id: p.id || uid(), p1: String(p.p1 == null ? '' : p.p1), p2: String(p.p2 == null ? '' : p.p2) };
  });

  const sessions = [];

  // Migrér gammelt format: sessions med `totals` -> én runde med totalerne
  (s.sessions || []).forEach(function (x) {
    const rounds = Array.isArray(x.rounds) ? x.rounds : [];
    const totals = Array.isArray(x.totals) ? x.totals : null;
    const finalRounds = [];

    if (rounds.length || totals == null) {
      rounds.forEach(function (r) {
        const arr = Array.isArray(r) ? r.slice(0, pairs.length) : [];
        while (arr.length < pairs.length) arr.push(null);
        finalRounds.push(arr.map(parseNum));
      });
    }
    if (totals != null) {
      const arr = totals.slice(0, pairs.length);
      while (arr.length < pairs.length) arr.push(null);
      finalRounds.push(arr.map(function (v) { return parseNum(v); }));
    }

    sessions.push({
      id: x.id || uid(),
      ts: typeof x.ts === 'number' ? x.ts : Date.now(),
      date: x.date || todayISO(),
      title: String(x.title == null ? '' : x.title),
      rounds: finalRounds
    });
  });

  // Migrér gammel arbejdssession (`current`), hvis den havde indhold
  if (s.current) {
    const cur = s.current;
    const hasRounds = Array.isArray(cur.rounds) && cur.rounds.length > 0;
    const hasTitle = cur.title && String(cur.title).trim() !== '';
    if (hasRounds || hasTitle) {
      const rounds = (cur.rounds || []).map(function (r) {
        const arr = Array.isArray(r) ? r.slice(0, pairs.length) : [];
        while (arr.length < pairs.length) arr.push(null);
        return arr.map(parseNum);
      });
      sessions.push({
        id: uid(),
        ts: Date.now(),
        date: cur.date || todayISO(),
        title: String(cur.title || ''),
        rounds: rounds
      });
    }
  }

  let selectedSessionId = s.selectedSessionId || null;
  if (!sessions.some(function (x) { return x.id === selectedSessionId; })) {
    selectedSessionId = sessions.length ? sessions[sessions.length - 1].id : null;
  }

  return { pairs: pairs, sessions: sessions, selectedSessionId: selectedSessionId };
}

export function replaceState(s) {
  state = normalizeState(s);
  return state;
}

export function selectedSession() {
  return state.sessions.find(function (x) { return x.id === state.selectedSessionId; }) || null;
}

export function sessionTotals(s) {
  return state.pairs.map(function (_, p) {
    return (s.rounds || []).reduce(function (sum, r) {
      return sum + (r[p] == null ? 0 : r[p]);
    }, 0);
  });
}

export function selectedTotals() {
  const s = selectedSession();
  return s ? sessionTotals(s) : state.pairs.map(function () { return 0; });
}

export function grandTotals() {
  return state.pairs.map(function (_, p) {
    return state.sessions.reduce(function (sum, s) {
      return sum + sessionTotals(s)[p];
    }, 0);
  });
}

export function sortedSessions() {
  return state.sessions.slice().sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.ts || 0) - (b.ts || 0);
  });
}
