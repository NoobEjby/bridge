// Tilstand (single source of truth) og domæneberegninger.
import { uid, parseNum, todayISO } from './utils.js';

export let state = {
  pairs: [],
  tournaments: [],
  sessions: [],
  selectedSessionId: null,
  selectedTournamentId: null
};

function normalizeState(s) {
  const pairs = (s.pairs || []).map(function (p) {
    return {
      id: p.id || uid(),
      p1: String(p.p1 == null ? '' : p.p1),
      p2: String(p.p2 == null ? '' : p.p2),
      archived: !!p.archived
    };
  });

  const pairIdSet = {};
  pairs.forEach(function (p) { pairIdSet[p.id] = true; });

  const hadTournaments = Array.isArray(s.tournaments);
  const tournaments = (hadTournaments ? (s.tournaments || []) : []).map(function (t) {
    const pairIds = Array.isArray(t.pairIds)
      ? t.pairIds.filter(function (id) { return pairIdSet[id]; })
      : [];
    return {
      id: t.id || uid(),
      ts: typeof t.ts === 'number' ? t.ts : Date.now(),
      name: String(t.name == null ? '' : t.name),
      pairIds: pairIds
    };
  });

  const sessions = [];

  // Migrér gammelt format: sessions med `totals` -> én runde med totalerne
  (s.sessions || []).forEach(function (x) {
    const sessionTournament = tournaments.find(function (t) { return t.id === x.tournamentId; }) || null;
    const hasPairIds = Array.isArray(x.pairIds) && x.pairIds.length > 0;
    const columnIds = hasPairIds
      ? x.pairIds.filter(function (id) { return pairIdSet[id]; })
      : (sessionTournament && Array.isArray(sessionTournament.pairIds) && sessionTournament.pairIds.length
          ? sessionTournament.pairIds.filter(function (id) { return pairIdSet[id]; })
          : pairs.map(function (p) { return p.id; }));

    const rounds = Array.isArray(x.rounds) ? x.rounds : [];
    const totals = Array.isArray(x.totals) ? x.totals : null;
    const finalRounds = [];

    if (rounds.length || totals == null) {
      rounds.forEach(function (r) {
        const arr = Array.isArray(r) ? r.slice(0, columnIds.length) : [];
        while (arr.length < columnIds.length) arr.push(null);
        finalRounds.push(arr.map(parseNum));
      });
    }
    if (totals != null) {
      const arr = totals.slice(0, columnIds.length);
      while (arr.length < columnIds.length) arr.push(null);
      finalRounds.push(arr.map(function (v) { return parseNum(v); }));
    }

    sessions.push({
      id: x.id || uid(),
      ts: typeof x.ts === 'number' ? x.ts : Date.now(),
      date: x.date || todayISO(),
      title: String(x.title == null ? '' : x.title),
      tournamentId: x.tournamentId == null ? null : x.tournamentId,
      pairIds: hasPairIds ? columnIds : null,
      rounds: finalRounds
    });
  });

  // Migrér gammel arbejdssession (`current`), hvis den havde indhold
  if (s.current) {
    const cur = s.current;
    const hasRounds = Array.isArray(cur.rounds) && cur.rounds.length > 0;
    const hasTitle = cur.title && String(cur.title).trim() !== '';
    if (hasRounds || hasTitle) {
      const columnIds = pairs.map(function (p) { return p.id; });
      const rounds = (cur.rounds || []).map(function (r) {
        const arr = Array.isArray(r) ? r.slice(0, columnIds.length) : [];
        while (arr.length < columnIds.length) arr.push(null);
        return arr.map(parseNum);
      });
      sessions.push({
        id: uid(),
        ts: Date.now(),
        date: cur.date || todayISO(),
        title: String(cur.title || ''),
        tournamentId: null,
        pairIds: null,
        rounds: rounds
      });
    }
  }

  const validTournamentIds = {};
  tournaments.forEach(function (t) { validTournamentIds[t.id] = true; });

  // Migrér gammelt format: saml eksisterende sessions i en "Generel"-turnering.
  if (!hadTournaments) {
    const t = { id: uid(), ts: Date.now(), name: 'Generel', pairIds: pairs.map(function (p) { return p.id; }) };
    tournaments.push(t);
    validTournamentIds[t.id] = true;
    sessions.forEach(function (sess) { sess.tournamentId = t.id; });
  }

  // Sørg for, at alle sessions hører til en gyldig turnering.
  if (!tournaments.length && sessions.length) {
    const t = { id: uid(), ts: Date.now(), name: 'Generel', pairIds: pairs.map(function (p) { return p.id; }) };
    tournaments.push(t);
    validTournamentIds[t.id] = true;
  }
  sessions.forEach(function (sess) {
    if (!validTournamentIds[sess.tournamentId]) {
      const t = tournaments[0];
      sess.tournamentId = t ? t.id : null;
    }
  });

  let selectedSessionId = s.selectedSessionId || null;
  if (!sessions.some(function (x) { return x.id === selectedSessionId; })) {
    selectedSessionId = sessions.length ? sessions[sessions.length - 1].id : null;
  }

  let selectedTournamentId = s.selectedTournamentId || null;
  if (!tournaments.some(function (x) { return x.id === selectedTournamentId; })) {
    selectedTournamentId = tournaments.length ? tournaments[tournaments.length - 1].id : null;
  }

  return {
    pairs: pairs,
    tournaments: tournaments,
    sessions: sessions,
    selectedSessionId: selectedSessionId,
    selectedTournamentId: selectedTournamentId
  };
}

export function replaceState(s) {
  state = normalizeState(s);
  return state;
}

export function pairById(id) {
  return state.pairs.find(function (p) { return p.id === id; }) || null;
}

export function activePairs() {
  return state.pairs.filter(function (p) { return !p.archived; });
}

export function tournamentById(id) {
  return state.tournaments.find(function (t) { return t.id === id; }) || null;
}

export function selectedTournament() {
  return tournamentById(state.selectedTournamentId);
}

export function selectedSession() {
  return state.sessions.find(function (x) { return x.id === state.selectedSessionId; }) || null;
}

export function sessionsInTournament(tournamentId) {
  return state.sessions.filter(function (s) { return s.tournamentId === tournamentId; });
}

export function sortedSessions(list) {
  const arr = (list || state.sessions).slice();
  return arr.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? -1 : 1;
    return (a.ts || 0) - (b.ts || 0);
  });
}

export function sessionPairIds(s) {
  if (Array.isArray(s.pairIds) && s.pairIds.length) return s.pairIds;
  const t = tournamentById(s.tournamentId);
  if (t && Array.isArray(t.pairIds) && t.pairIds.length) return t.pairIds;
  return activePairs().map(function (p) { return p.id; });
}

export function sessionTotals(s) {
  const ids = sessionPairIds(s);
  return ids.map(function (_, p) {
    return (s.rounds || []).reduce(function (sum, r) {
      return sum + (r[p] == null ? 0 : r[p]);
    }, 0);
  });
}

export function sessionTotalsForColumns(s, ids) {
  const sids = sessionPairIds(s);
  return ids.map(function (id) {
    const p = sids.indexOf(id);
    if (p === -1) return 0;
    return (s.rounds || []).reduce(function (sum, r) {
      return sum + (r[p] == null ? 0 : r[p]);
    }, 0);
  });
}

export function selectedTotals() {
  const s = selectedSession();
  return s ? sessionTotals(s) : [];
}

export function tournamentColumnIds(t) {
  const ids = [];
  (t.pairIds || []).forEach(function (id) { if (ids.indexOf(id) === -1) ids.push(id); });
  sessionsInTournament(t.id).forEach(function (s) {
    sessionPairIds(s).forEach(function (id) {
      if (ids.indexOf(id) === -1) ids.push(id);
    });
  });
  return ids;
}

export function totalsForSessions(sessions, ids) {
  return ids.map(function (id) {
    return sessions.reduce(function (sum, s) {
      const p = sessionPairIds(s).indexOf(id);
      if (p === -1) return sum;
      return sum + (s.rounds || []).reduce(function (rsum, r) {
        return rsum + (r[p] == null ? 0 : r[p]);
      }, 0);
    }, 0);
  });
}

export function grandTotalsForIds(ids) {
  return totalsForSessions(state.sessions, ids);
}

export function grandTotals() {
  return grandTotalsForIds(state.pairs.map(function (p) { return p.id; }));
}
