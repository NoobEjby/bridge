// Brugerflade: rendering og event-håndtering.
import {
  uid, esc, todayISO, fmtDate, parseNum, fmt, fmtInput, displayPair
} from './utils.js';
import {
  state, selectedSession, selectedTournament, sessionTotals, sortedSessions,
  replaceState, activePairs, pairById, sessionsInTournament, sessionPairIds,
  sessionTotalsForColumns, tournamentColumnIds, totalsForSessions
} from './state.js';
import { save } from './storage.js';
import { exportSessionXlsx, exportOverviewXlsx, exportTournamentXlsx, exportBackup } from './xlsx.js';
import { signInGoogle, signOutGoogle } from './firebase.js';

let activeTab = 'pairs';
let modalContext = null;

function pairHeaderHTML(pair, i) {
  const names = [pair.p1, pair.p2].map(function (n) {
    return n && n.trim() ? n.trim() : '\u2014';
  }).join(' & ');
  const note = pair && pair.archived ? ' <span class="archived-note">(slettet)</span>' : '';
  return '<div class="pair-col"><div class="pair-num">Par ' + (i + 1) + '</div>' +
    '<div class="pair-players">' + esc(names) + note + '</div></div>';
}

function roundInputHTML(value, r, p) {
  return '<input type="text" inputmode="decimal" class="num-input" data-round-input ' +
    'data-round="' + r + '" data-pair="' + p + '" value="' + esc(fmtInput(value)) + '" ' +
    'autocomplete="off" aria-label="Runde ' + (r + 1) + ', Par ' + (p + 1) + '">';
}

function renderPairs() {
  const el = document.getElementById('pairs-section');
  const pairs = activePairs();
  let html = '';
  if (pairs.length) {
    html = pairs.map(function (p, i) {
      return '<div class="pair-item">' +
        '<div class="pair-item-label"><strong>Par ' + (i + 1) + '</strong>: ' + esc(displayPair(p)) + '</div>' +
        '<div class="pair-item-actions">' +
        '<button data-action="edit-pair" data-id="' + esc(p.id) + '">Rediger</button>' +
        '<button data-action="delete-pair" data-id="' + esc(p.id) + '" class="danger">Slet</button>' +
        '</div></div>';
    }).join('');
  } else {
    html = '<div class="empty small">Ingen aktive par. Opret dit første par nedenfor.</div>';
  }
  if (state.pairs.some(function (p) { return p.archived; })) {
    html += '<div class="archived-info">Slettede par bevares i de spillesessioner, de har deltaget i.</div>';
  }
  html += '<div class="add-pair-form">' +
    '<input type="text" id="new-p1" placeholder="Spiller 1" autocomplete="off">' +
    '<input type="text" id="new-p2" placeholder="Spiller 2" autocomplete="off">' +
    '<button data-action="add-pair" class="primary">Tilf\u00f8j par</button>' +
    '</div>';
  el.innerHTML = html;
}

function sessionOptionsHTML() {
  const t = selectedTournament();
  const sessions = sortedSessions(sessionsInTournament(t ? t.id : null));
  if (!sessions.length) return '<option value="">— Ingen spillesessioner i turneringen —</option>';
  return sessions.map(function (s) {
    const label = fmtDate(s.date) + (s.title ? ' – ' + s.title : '');
    const sel = s.id === state.selectedSessionId ? ' selected' : '';
    return '<option value="' + esc(s.id) + '"' + sel + '>' + esc(label) + '</option>';
  }).join('');
}

function tournamentOptionsHTML() {
  if (!state.tournaments.length) return '<option value="">— Ingen turneringer —</option>';
  return state.tournaments.map(function (t) {
    const sel = t.id === state.selectedTournamentId ? ' selected' : '';
    return '<option value="' + esc(t.id) + '"' + sel + '>' + esc(t.name || 'Unavngiven turnering') + '</option>';
  }).join('');
}

function renderSessionTab() {
  const panel = document.getElementById('tab1-content');
  const t = selectedTournament();
  if (!t) {
    panel.innerHTML = '<div class="empty">Vælg eller opret en turnering under fanen “Turneringer” først.</div>';
    return;
  }
  const s = selectedSession();

  let html = '<div class="session-toolbar no-print">' +
    '<label class="inline-label">Turnering' +
    '<select id="tournament-select">' + tournamentOptionsHTML() + '</select></label>' +
    '<label class="inline-label">Vælg spillesession' +
    '<select id="session-select">' + sessionOptionsHTML() + '</select></label>' +
    '<button data-action="new-session" class="primary">Ny spillesession</button>' +
    (s ? '<button data-action="delete-session" data-id="' + esc(s.id) + '" class="danger">Slet denne spillesession</button>' : '') +
    '</div>';

  if (!s) {
    html += '<div class="empty">Ingen spillesession valgt. Tryk på “Ny spillesession” for at oprette en.</div>';
    panel.innerHTML = html;
    return;
  }

  const cols = sessionPairIds(s);

  html += '<div class="session-meta no-print">' +
    '<label>Spillesessionens navn (valgfrit)' +
    '<input type="text" id="session-title" value="' + esc(s.title) + '" placeholder="F.eks. Marts" autocomplete="off">' +
    '</label>' +
    '<label>Dato' +
    '<input type="date" id="session-date" value="' + esc(s.date || todayISO()) + '">' +
    '</label>' +
    '</div>';

  const rounds = s.rounds || [];
  html += '<div class="table-wrap"><table class="score-table">' +
    '<thead><tr><th class="row-label">Runde</th>' +
    cols.map(function (id, i) {
      const pair = pairById(id);
      return '<th>' + (pair ? pairHeaderHTML(pair, i) : '<div class="pair-col"><div class="pair-players">Ukendt par</div></div>') + '</th>';
    }).join('') +
    '</tr></thead>' +
    '<tbody>';

  if (rounds.length) {
    html += rounds.map(function (round, r) {
      return '<tr><th class="row-label">Runde ' + (r + 1) + '</th>' +
        cols.map(function (_, p) { return '<td>' + roundInputHTML(round[p], r, p) + '</td>'; }).join('') +
        '</tr>';
    }).join('');
  } else {
    html += '<tr><th class="row-label empty-row" colspan="' + (cols.length + 1) + '">Ingen runder endnu. Tryk på “+ Tilføj runde”.</th></tr>';
  }

  html += '</tbody>' +
    '<tfoot><tr class="total-row"><th class="row-label">Session total</th>' +
    sessionTotals(s).map(function (val) { return '<td class="total-cell">' + fmt(val) + '</td>'; }).join('') +
    '</tr></tfoot>' +
    '</table></div>';

  html += '<div class="actions no-print">' +
    '<button data-action="add-round" class="primary">+ Tilføj runde</button>' +
    '<button data-action="delete-round">Slet sidste runde</button>' +
    '<button data-action="export-session-xlsx">Eksporter spillesession til Excel (.xlsx)</button>' +
    '</div>';

  panel.innerHTML = html;
}

function sessionRowHTML(s, colIds) {
  const label = fmtDate(s.date) + (s.title ? ' – ' + s.title : '');
  const totals = sessionTotalsForColumns(s, colIds);
  const cells = colIds.map(function (_, p) {
    return '<td class="num-cell">' + fmt(totals[p]) + '</td>';
  }).join('');
  return '<tr>' +
    '<th class="row-label session-label"><div>' + esc(label) + '</div>' +
    '<div class="row-actions no-print">' +
    '<button data-action="edit-session" data-id="' + esc(s.id) + '">Rediger</button>' +
    '<button data-action="delete-session" data-id="' + esc(s.id) + '" class="danger">Slet</button>' +
    '</div></th>' + cells + '</tr>';
}

function renderOverview() {
  const panel = document.getElementById('tab2-content');
  if (!state.tournaments.length) {
    panel.innerHTML = '<div class="empty">Opret en turnering under fanen “Turneringer” for at se oversigten.</div>';
    return;
  }
  let html = '<div class="actions no-print" style="margin-top:0">' +
    '<button data-action="export-tournament-xlsx" class="primary">Eksporter turnering til Excel (overblik + spillesessioner)</button>' +
    '<button data-action="export-overview-xlsx">Eksporter kun turnerings-overblik (.xlsx)</button>' +
    '</div>';

  state.tournaments.forEach(function (t) {
    const colIds = tournamentColumnIds(t);
    const sessions = sortedSessions(sessionsInTournament(t.id));
    if (!colIds.length) {
      html += '<h3 class="tournament-heading">' + esc(t.name || 'Unavngiven turnering') + '</h3>' +
        '<div class="empty small">Ingen par i denne turnering endnu. Tilføj par under fanen “Turneringer”.</div>';
      return;
    }
    html += '<h3 class="tournament-heading">' + esc(t.name || 'Unavngiven turnering') + '</h3>' +
      '<div class="table-wrap"><table class="score-table">' +
      '<thead><tr><th class="row-label">Spillesession</th>' +
      colIds.map(function (id, i) {
        const pair = pairById(id);
        return '<th>' + (pair ? pairHeaderHTML(pair, i) : '<div class="pair-col"><div class="pair-players">Ukendt par</div></div>') + '</th>';
      }).join('') +
      '</tr></thead>' +
      '<tbody>';

    if (sessions.length) {
      html += sessions.map(function (s) { return sessionRowHTML(s, colIds); }).join('');
    } else {
      html += '<tr><th class="row-label empty-row" colspan="' + (colIds.length + 1) + '">Ingen spillesessioner i denne turnering endnu.</th></tr>';
    }

    html += '</tbody>' +
      '<tfoot><tr class="total-row"><th class="row-label">Samlet total</th>' +
      totalsForSessions(sessions, colIds).map(function (val) { return '<td class="total-cell">' + fmt(val) + '</td>'; }).join('') +
      '</tr></tfoot>' +
      '</table></div>';
  });

  panel.innerHTML = html;
}

function tournamentItemHTML(t) {
  const isSel = t.id === state.selectedTournamentId;
  const sessions = sortedSessions(sessionsInTournament(t.id));

  const pairsHTML = (t.pairIds || []).map(function (id) {
    const pair = pairById(id);
    if (!pair) return '';
    const label = displayPair(pair) + (pair.archived ? ' (slettet)' : '');
    return '<span class="tournament-pair-chip">' +
      '<span>' + esc(label) + '</span>' +
      '<button data-action="remove-pair-from-tournament" data-tournament="' + esc(t.id) + '" data-pair="' + esc(id) + '" class="chip-btn danger-inline" title="Fjern par fra turneringen">×</button>' +
      '</span>';
  }).join('');

  const sessionsHTML = sessions.map(function (s) {
    return '<div class="tournament-session-row">' +
      '<span>' + esc(fmtDate(s.date) + (s.title ? ' – ' + s.title : '')) + '</span>' +
      '<span class="row-actions">' +
      '<button data-action="edit-session" data-id="' + esc(s.id) + '">Rediger</button>' +
      '<button data-action="delete-session" data-id="' + esc(s.id) + '" class="danger">Slet</button>' +
      '</span></div>';
  }).join('') || '<div class="empty small">Ingen spillesessioner endnu.</div>';

  return '<div class="tournament-card' + (isSel ? ' selected' : '') + '">' +
    '<div class="tournament-card-head">' +
      '<div class="tournament-card-title">' +
        '<input type="text" value="' + esc(t.name) + '" placeholder="Turneringens navn" data-tournament-name data-id="' + esc(t.id) + '" autocomplete="off">' +
      '</div>' +
      '<div class="tournament-card-actions">' +
        '<button data-action="select-tournament" data-id="' + esc(t.id) + '" class="' + (isSel ? 'primary' : '') + '">' + (isSel ? 'Valgt' : 'Vælg') + '</button>' +
        '<button data-action="delete-tournament" data-id="' + esc(t.id) + '" class="danger">Slet turnering</button>' +
      '</div>' +
    '</div>' +
    '<div class="tournament-section"><strong>Par</strong>' +
      '<div class="tournament-pair-chips">' + (pairsHTML || '<span class="muted">Ingen par tilføjet.</span>') + '</div>' +
      '<button data-action="add-pair-to-tournament" data-id="' + esc(t.id) + '" class="primary">Tilføj par</button>' +
    '</div>' +
    '<div class="tournament-section"><strong>Spillesessioner</strong>' +
      sessionsHTML +
      '<button data-action="new-session-in-tournament" data-id="' + esc(t.id) + '" class="primary">Ny spillesession</button>' +
    '</div>' +
    '</div>';
}

function renderTournaments() {
  const panel = document.getElementById('tab3-content');
  let html = '<div class="actions no-print" style="margin-top:0">' +
    '<button data-action="new-tournament" class="primary">+ Ny turnering</button>' +
    '</div>';
  if (!state.tournaments.length) {
    html += '<div class="empty">Ingen turneringer endnu. Opret din første turnering for at samle spillesessioner.</div>';
  } else {
    html += state.tournaments.map(tournamentItemHTML).join('');
  }
  panel.innerHTML = html;
}

function renderTabs() {
  const btns = document.querySelectorAll('.tab-btn');
  btns.forEach(function (b) {
    b.classList.toggle('active', b.dataset.action === 'tab-' + activeTab);
  });
  document.getElementById('panel-pairs').classList.toggle('hidden', activeTab !== 'pairs');
  document.getElementById('panel-tournaments').classList.toggle('hidden', activeTab !== 'tournaments');
  document.getElementById('panel-session').classList.toggle('hidden', activeTab !== 'session');
  document.getElementById('panel-overview').classList.toggle('hidden', activeTab !== 'overview');
}

export function renderAll() {
  renderPairs();
  renderTournaments();
  renderSessionTab();
  renderOverview();
  renderTabs();
}

function updateTotals() {
  const s = selectedSession();
  if (!s) return;
  const totals = sessionTotals(s);
  const cells = document.querySelectorAll('#tab1-content tfoot .total-cell');
  cells.forEach(function (td, i) {
    if (i < totals.length) td.textContent = fmt(totals[i]);
  });
}

function openModal(title, bodyHTML, onSave) {
  modalContext = { onSave: onSave };
  document.getElementById('modal-title').textContent = title;
  document.getElementById('modal-body').innerHTML = bodyHTML;
  document.getElementById('modal-backdrop').classList.remove('hidden');
}

function closeModal() {
  modalContext = null;
  document.getElementById('modal-backdrop').classList.add('hidden');
}

let saveTimer = null;
function debounceSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
}

export function initUI() {
  document.addEventListener('click', function (e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    switch (action) {
      case 'tab-pairs':
        activeTab = 'pairs'; renderTabs(); break;
      case 'tab-tournaments':
        activeTab = 'tournaments'; renderTabs(); break;
      case 'tab-session':
        activeTab = 'session'; renderTabs(); break;
      case 'tab-overview':
        activeTab = 'overview'; renderTabs(); break;

      case 'add-pair': {
        const p1 = document.getElementById('new-p1').value.trim();
        const p2 = document.getElementById('new-p2').value.trim();
        if (!p1 && !p2) { alert('Indtast mindst \u00e9t spillernavn.'); return; }
        state.pairs.push({ id: uid(), p1: p1, p2: p2, archived: false });
        save(); renderAll();
        break;
      }

      case 'edit-pair': {
        const pair = state.pairs.find(function (p) { return p.id === btn.dataset.id; });
        if (!pair) return;
        openModal('Rediger par',
          '<label>Spiller 1<input type="text" id="mp1" value="' + esc(pair.p1) + '" autocomplete="off"></label>' +
          '<label>Spiller 2<input type="text" id="mp2" value="' + esc(pair.p2) + '" autocomplete="off"></label>',
          function () {
            const p1 = document.getElementById('mp1').value.trim();
            const p2 = document.getElementById('mp2').value.trim();
            if (!p1 && !p2) { alert('Indtast mindst \u00e9t spillernavn.'); return false; }
            pair.p1 = p1; pair.p2 = p2;
            save(); renderAll();
            return true;
          });
        break;
      }

      case 'delete-pair': {
        const pair = state.pairs.find(function (p) { return p.id === btn.dataset.id; });
        if (!pair) return;
        const label = displayPair(pair);
        if (!confirm('Slet ' + label + '?\n\nParret fjernes fra listen over aktive par, men bevares i de spillesessioner, det har deltaget i.')) return;
        pair.archived = true;
        state.tournaments.forEach(function (t) {
          t.pairIds = (t.pairIds || []).filter(function (id) { return id !== pair.id; });
        });
        save(); renderAll();
        break;
      }

      case 'add-round': {
        const s = selectedSession();
        if (!s) { alert('Opret eller vælg en spillesession først.'); return; }
        s.rounds = s.rounds || [];
        s.rounds.push(sessionPairIds(s).map(function () { return null; }));
        save(); renderAll();
        break;
      }

      case 'delete-round': {
        const s = selectedSession();
        if (!s || !(s.rounds || []).length) { alert('Der er ingen runder at slette.'); return; }
        if (!confirm('Slet den sidste runde?')) return;
        s.rounds.pop();
        save(); renderAll();
        break;
      }

      case 'new-session': {
        const t = selectedTournament();
        if (!t) { alert('Vælg eller opret en turnering under fanen “Turneringer” først.'); return; }
        if (!(t.pairIds || []).length) { alert('Tilføj mindst ét par til turneringen først.'); return; }
        const s = { id: uid(), ts: Date.now(), date: todayISO(), title: '', tournamentId: t.id, pairIds: (t.pairIds || []).slice(), rounds: [] };
        state.sessions.push(s);
        state.selectedSessionId = s.id;
        save(); renderAll();
        break;
      }

      case 'new-session-in-tournament': {
        const t = state.tournaments.find(function (x) { return x.id === btn.dataset.id; });
        if (!t) return;
        if (!(t.pairIds || []).length) { alert('Tilføj mindst ét par til turneringen først.'); return; }
        const s = { id: uid(), ts: Date.now(), date: todayISO(), title: '', tournamentId: t.id, pairIds: (t.pairIds || []).slice(), rounds: [] };
        state.sessions.push(s);
        state.selectedSessionId = s.id;
        state.selectedTournamentId = t.id;
        save(); renderAll();
        break;
      }

      case 'edit-session': {
        const s = state.sessions.find(function (x) { return x.id === btn.dataset.id; });
        if (!s) return;
        state.selectedSessionId = s.id;
        state.selectedTournamentId = s.tournamentId || state.selectedTournamentId;
        activeTab = 'session';
        save();
        renderAll();
        break;
      }

      case 'delete-session': {
        const id = btn.dataset.id;
        const s = state.sessions.find(function (x) { return x.id === id; });
        if (!s) return;
        if (!confirm('Slet spillesessionen fra ' + fmtDate(s.date) + (s.title ? ' – ' + s.title : '') + '?')) return;
        state.sessions = state.sessions.filter(function (x) { return x.id !== id; });
        if (state.selectedSessionId === id) {
          state.selectedSessionId = state.sessions.length ? state.sessions[state.sessions.length - 1].id : null;
        }
        save(); renderAll();
        break;
      }

      case 'new-tournament': {
        openModal('Ny turnering',
          '<label>Turneringens navn<input type="text" id="mtourname" value="" placeholder="F.eks. Årets bridge 2026" autocomplete="off"></label>',
          function () {
            const name = document.getElementById('mtourname').value.trim();
            if (!name) { alert('Indtast et navn til turneringen.'); return false; }
            const t = { id: uid(), ts: Date.now(), name: name, pairIds: [] };
            state.tournaments.push(t);
            state.selectedTournamentId = t.id;
            save(); renderAll();
            return true;
          });
        break;
      }

      case 'select-tournament': {
        const t = state.tournaments.find(function (x) { return x.id === btn.dataset.id; });
        if (!t) return;
        state.selectedTournamentId = t.id;
        const tSessions = sortedSessions(sessionsInTournament(t.id));
        state.selectedSessionId = tSessions.length ? tSessions[tSessions.length - 1].id : null;
        save(); renderAll();
        break;
      }

      case 'delete-tournament': {
        const t = state.tournaments.find(function (x) { return x.id === btn.dataset.id; });
        if (!t) return;
        const count = sessionsInTournament(t.id).length;
        if (!confirm('Slet turneringen “' + (t.name || 'Unavngiven turnering') + '”' + (count ? ' og dens ' + count + ' spillesession(er)?' : '?'))) return;
        state.sessions = state.sessions.filter(function (x) { return x.tournamentId !== t.id; });
        state.tournaments = state.tournaments.filter(function (x) { return x.id !== t.id; });
        if (state.selectedTournamentId === t.id) {
          state.selectedTournamentId = state.tournaments.length ? state.tournaments[state.tournaments.length - 1].id : null;
        }
        if (!state.sessions.some(function (x) { return x.id === state.selectedSessionId; })) {
          state.selectedSessionId = state.sessions.length ? state.sessions[state.sessions.length - 1].id : null;
        }
        save(); renderAll();
        break;
      }

      case 'add-pair-to-tournament': {
        const t = state.tournaments.find(function (x) { return x.id === btn.dataset.id; });
        if (!t) return;
        const candidates = activePairs().filter(function (p) { return (t.pairIds || []).indexOf(p.id) === -1; });
        if (!candidates.length) { alert('Der er ingen aktive par at tilføje. Opret flere par under fanen “Par”.'); return; }
        openModal('Tilføj par til turnering',
          '<div class="modal-pair-grid">' + candidates.map(function (p) {
            return '<label class="pair-check"><input type="checkbox" id="tp-' + esc(p.id) + '" value="' + esc(p.id) + '"> ' + esc(displayPair(p)) + '</label>';
          }).join('') + '</div>',
          function () {
            const checked = candidates.filter(function (p) {
              const cb = document.getElementById('tp-' + p.id);
              return cb && cb.checked;
            });
            if (!checked.length) { alert('Vælg mindst ét par.'); return false; }
            checked.forEach(function (p) {
              t.pairIds = t.pairIds || [];
              if (t.pairIds.indexOf(p.id) !== -1) return;
              t.pairIds.push(p.id);
              sessionsInTournament(t.id).forEach(function (s) {
                s.pairIds = s.pairIds && s.pairIds.length ? s.pairIds.slice() : sessionPairIds(s).slice();
                if (s.pairIds.indexOf(p.id) !== -1) return;
                s.pairIds.push(p.id);
                (s.rounds || []).forEach(function (r) { r.push(null); });
              });
            });
            save(); renderAll();
            return true;
          });
        break;
      }

      case 'remove-pair-from-tournament': {
        const t = state.tournaments.find(function (x) { return x.id === btn.dataset.tournament; });
        if (!t) return;
        const pair = pairById(btn.dataset.pair);
        if (!confirm('Fjern ' + (pair ? displayPair(pair) : 'parret') + ' fra turneringen?\n\nHistorik i spillesessioner bevares.')) return;
        t.pairIds = (t.pairIds || []).filter(function (id) { return id !== btn.dataset.pair; });
        save(); renderAll();
        break;
      }

      case 'google-login': signInGoogle(); break;
      case 'google-logout': signOutGoogle(); break;

      case 'export-session-xlsx': exportSessionXlsx(); break;
      case 'export-overview-xlsx': exportOverviewXlsx(); break;
      case 'export-tournament-xlsx': exportTournamentXlsx(); break;
      case 'export-backup': exportBackup(); break;
      case 'import-backup': document.getElementById('import-file').click(); break;

      case 'modal-save':
        if (modalContext && modalContext.onSave) {
          if (modalContext.onSave() === false) break;
        }
        closeModal();
        break;

      case 'modal-cancel':
        closeModal();
        break;
    }
  });

  document.addEventListener('input', function (e) {
    const el = e.target;
    const s = selectedSession();
    if (el.matches && el.matches('[data-round-input]')) {
      const r = parseInt(el.dataset.round, 10);
      const p = parseInt(el.dataset.pair, 10);
      if (s && s.rounds && s.rounds[r]) s.rounds[r][p] = parseNum(el.value);
      updateTotals();
      renderOverview();
      debounceSave();
    } else if (el.id === 'session-title') {
      if (s) { s.title = el.value; renderOverview(); debounceSave(); }
    } else if (el.id === 'session-date') {
      if (s) { s.date = el.value; renderOverview(); debounceSave(); }
    } else if (el.matches && el.matches('[data-tournament-name]')) {
      const t = state.tournaments.find(function (x) { return x.id === el.dataset.id; });
      if (t) { t.name = el.value; debounceSave(); }
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'session-select') {
      state.selectedSessionId = e.target.value || null;
      save();
      renderSessionTab();
      renderOverview();
    } else if (e.target && e.target.id === 'tournament-select') {
      state.selectedTournamentId = e.target.value || null;
      const tSessions = sortedSessions(sessionsInTournament(state.selectedTournamentId));
      state.selectedSessionId = tSessions.length ? tSessions[tSessions.length - 1].id : null;
      save();
      renderSessionTab();
      renderOverview();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter') return;

    if (e.target.matches && (e.target.id === 'new-p1' || e.target.id === 'new-p2')) {
      e.preventDefault();
      const btn = document.querySelector('[data-action="add-pair"]');
      if (btn) btn.click();
      return;
    }

    if (e.target.matches && e.target.matches('.num-input[data-round-input]')) {
      e.preventDefault();
      const inputs = Array.prototype.slice.call(document.querySelectorAll('.num-input[data-round-input]'));
      const idx = inputs.indexOf(e.target);
      const next = inputs[idx + 1];
      if (next) next.focus();
      else {
        const addBtn = document.querySelector('[data-action="add-round"]');
        if (addBtn) addBtn.focus();
      }
      return;
    }

    if (e.target.closest && e.target.closest('#modal-backdrop') && e.target.tagName === 'INPUT') {
      e.preventDefault();
      const saveBtn = document.querySelector('[data-action="modal-save"]');
      if (saveBtn) saveBtn.click();
    }
  });

  document.getElementById('import-file').addEventListener('change', function (e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const data = JSON.parse(reader.result);
        const imported = data && data.state ? data.state : data;
        if (!imported || !Array.isArray(imported.pairs) || !Array.isArray(imported.sessions)) throw new Error('bad');
        if (!confirm('Erstat al nuv\u00e6rende data med indholdet af backup-filen?')) return;
        replaceState(imported);
        save(); renderAll();
      } catch (err) {
        alert('Kunne ikke l\u00e6se filen. V\u00e6lg en gyldig backup .json-fil.');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  });
}
