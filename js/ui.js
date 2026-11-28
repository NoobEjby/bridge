// Brugerflade: rendering og event-håndtering.
import {
  uid, esc, todayISO, fmtDate, parseNum, fmt, fmtInput, displayPair
} from './utils.js';
import {
  state, selectedSession, sessionTotals, selectedTotals, grandTotals, sortedSessions, replaceState
} from './state.js';
import { save } from './storage.js';
import { exportSessionXlsx, exportOverviewXlsx, exportAllXlsx, exportBackup } from './xlsx.js';
import { signInGoogle, signOutGoogle } from './firebase.js';

let activeTab = 'pairs';
let modalContext = null;

function pairHeaderHTML(pair, i) {
  const names = [pair.p1, pair.p2].map(function (n) {
    return n && n.trim() ? n.trim() : '\u2014';
  }).join(' & ');
  return '<div class="pair-col"><div class="pair-num">Par ' + (i + 1) + '</div>' +
    '<div class="pair-players">' + esc(names) + '</div></div>';
}

function roundInputHTML(value, r, p) {
  return '<input type="text" inputmode="decimal" class="num-input" data-round-input ' +
    'data-round="' + r + '" data-pair="' + p + '" value="' + esc(fmtInput(value)) + '" ' +
    'autocomplete="off" aria-label="Runde ' + (r + 1) + ', Par ' + (p + 1) + '">';
}

function renderPairs() {
  const el = document.getElementById('pairs-section');
  let html = '';
  if (state.pairs.length) {
    html = state.pairs.map(function (p, i) {
      return '<div class="pair-item">' +
        '<div class="pair-item-label"><strong>Par ' + (i + 1) + '</strong>: ' + esc(displayPair(p)) + '</div>' +
        '<div class="pair-item-actions">' +
        '<button data-action="edit-pair" data-id="' + esc(p.id) + '">Rediger</button>' +
        '<button data-action="delete-pair" data-id="' + esc(p.id) + '" class="danger">Slet</button>' +
        '</div></div>';
    }).join('');
  } else {
    html = '<div class="empty small">Ingen par oprettet endnu. Opret dit første par nedenfor.</div>';
  }
  html += '<div class="add-pair-form">' +
    '<input type="text" id="new-p1" placeholder="Spiller 1" autocomplete="off">' +
    '<input type="text" id="new-p2" placeholder="Spiller 2" autocomplete="off">' +
    '<button data-action="add-pair" class="primary">Tilf\u00f8j par</button>' +
    '</div>';
  el.innerHTML = html;
}

function sessionOptionsHTML() {
  const sessions = sortedSessions();
  if (!sessions.length) return '<option value="">— Ingen spillesessioner —</option>';
  return sessions.map(function (s) {
    const label = fmtDate(s.date) + (s.title ? ' – ' + s.title : '');
    const sel = s.id === state.selectedSessionId ? ' selected' : '';
    return '<option value="' + esc(s.id) + '"' + sel + '>' + esc(label) + '</option>';
  }).join('');
}

function renderSessionTab() {
  const panel = document.getElementById('tab1-content');
  if (!state.pairs.length) {
    panel.innerHTML = '<div class="empty">Opret mindst ét par under fanen “Par” for at begynde.</div>';
    return;
  }
  const s = selectedSession();

  let html = '<div class="session-toolbar no-print">' +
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

  html += '<div class="session-meta no-print">' +
    '<label>Spillesessionens navn (valgfrit)' +
    '<input type="text" id="session-title" value="' + esc(s.title) + '" placeholder="F.eks. Onsdagsspil" autocomplete="off">' +
    '</label>' +
    '<label>Dato' +
    '<input type="date" id="session-date" value="' + esc(s.date || todayISO()) + '">' +
    '</label>' +
    '</div>';

  const rounds = s.rounds || [];
  html += '<div class="table-wrap"><table class="score-table">' +
    '<thead><tr><th class="row-label">Runde</th>' +
    state.pairs.map(function (p, i) { return '<th>' + pairHeaderHTML(p, i) + '</th>'; }).join('') +
    '</tr></thead>' +
    '<tbody>';

  if (rounds.length) {
    html += rounds.map(function (round, r) {
      return '<tr><th class="row-label">Runde ' + (r + 1) + '</th>' +
        round.map(function (v, p) { return '<td>' + roundInputHTML(v, r, p) + '</td>'; }).join('') +
        '</tr>';
    }).join('');
  } else {
    html += '<tr><th class="row-label empty-row" colspan="' + (state.pairs.length + 1) + '">Ingen runder endnu. Tryk på “+ Tilføj runde”.</th></tr>';
  }

  html += '</tbody>' +
    '<tfoot><tr class="total-row"><th class="row-label">Session total</th>' +
    sessionTotals(s).map(function (t) { return '<td class="total-cell">' + fmt(t) + '</td>'; }).join('') +
    '</tr></tfoot>' +
    '</table></div>';

  html += '<div class="actions no-print">' +
    '<button data-action="add-round" class="primary">+ Tilføj runde</button>' +
    '<button data-action="delete-round">Slet sidste runde</button>' +
    '<button data-action="export-session-xlsx">Eksporter spillesession til Excel (.xlsx)</button>' +
    '</div>';

  panel.innerHTML = html;
}

function sessionRowHTML(s) {
  const label = fmtDate(s.date) + (s.title ? ' – ' + s.title : '');
  const totals = sessionTotals(s);
  const cells = state.pairs.map(function (_, p) {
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
  if (!state.pairs.length) {
    panel.innerHTML = '<div class="empty">Opret mindst ét par for at se oversigten.</div>';
    return;
  }
  const sessions = sortedSessions();
  let html = '<div class="actions no-print" style="margin-top:0">' +
    '<button data-action="export-all-xlsx" class="primary">Eksporter alt til Excel (flere faner)</button>' +
    '<button data-action="export-overview-xlsx">Eksporter samlet overblik til Excel (.xlsx)</button>' +
    '</div>';

  html += '<div class="table-wrap"><table class="score-table">' +
    '<thead><tr><th class="row-label">Spillesession</th>' +
    state.pairs.map(function (p, i) { return '<th>' + pairHeaderHTML(p, i) + '</th>'; }).join('') +
    '</tr></thead>' +
    '<tbody>';

  if (sessions.length) {
    html += sessions.map(sessionRowHTML).join('');
  } else {
    html += '<tr><th class="row-label empty-row" colspan="' + (state.pairs.length + 1) + '">Ingen spillesessioner endnu.</th></tr>';
  }

  html += '</tbody>' +
    '<tfoot><tr class="total-row"><th class="row-label">Samlet total</th>' +
    grandTotals().map(function (t) { return '<td class="total-cell">' + fmt(t) + '</td>'; }).join('') +
    '</tr></tfoot>' +
    '</table></div>';

  panel.innerHTML = html;
}

function renderTabs() {
  const btns = document.querySelectorAll('.tab-btn');
  btns.forEach(function (b) {
    b.classList.toggle('active', b.dataset.action === 'tab-' + activeTab);
  });
  document.getElementById('panel-pairs').classList.toggle('hidden', activeTab !== 'pairs');
  document.getElementById('panel-session').classList.toggle('hidden', activeTab !== 'session');
  document.getElementById('panel-overview').classList.toggle('hidden', activeTab !== 'overview');
}

export function renderAll() {
  renderPairs();
  renderSessionTab();
  renderOverview();
  renderTabs();
}

function updateTotals() {
  if (!state.pairs.length) return;
  const totals = selectedTotals();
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
      case 'tab-session':
        activeTab = 'session'; renderTabs(); break;
      case 'tab-overview':
        activeTab = 'overview'; renderTabs(); break;

      case 'add-pair': {
        const p1 = document.getElementById('new-p1').value.trim();
        const p2 = document.getElementById('new-p2').value.trim();
        if (!p1 && !p2) { alert('Indtast mindst \u00e9t spillernavn.'); return; }
        state.pairs.push({ id: uid(), p1: p1, p2: p2 });
        state.sessions.forEach(function (s) {
          (s.rounds || []).forEach(function (r) { r.push(null); });
        });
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
        const idx = state.pairs.findIndex(function (p) { return p.id === btn.dataset.id; });
        if (idx === -1) return;
        const label = displayPair(state.pairs[idx]);
        if (!confirm('Slet ' + label + '?\n\nAlle point for dette par fjernes ogs\u00e5 fra runder og oversigt.')) return;
        state.pairs.splice(idx, 1);
        state.sessions.forEach(function (s) {
          (s.rounds || []).forEach(function (r) { r.splice(idx, 1); });
        });
        save(); renderAll();
        break;
      }

      case 'add-round': {
        const s = selectedSession();
        if (!s) { alert('Opret eller vælg en spillesession først.'); return; }
        s.rounds = s.rounds || [];
        s.rounds.push(state.pairs.map(function () { return null; }));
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
        if (!state.pairs.length) { alert('Opret mindst ét par under fanen “Par” først.'); return; }
        const s = { id: uid(), ts: Date.now(), date: todayISO(), title: '', rounds: [] };
        state.sessions.push(s);
        state.selectedSessionId = s.id;
        save(); renderAll();
        break;
      }

      case 'edit-session': {
        const s = state.sessions.find(function (x) { return x.id === btn.dataset.id; });
        if (!s) return;
        state.selectedSessionId = s.id;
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

      case 'google-login': signInGoogle(); break;
      case 'google-logout': signOutGoogle(); break;

      case 'export-session-xlsx': exportSessionXlsx(); break;
      case 'export-overview-xlsx': exportOverviewXlsx(); break;
      case 'export-all-xlsx': exportAllXlsx(); break;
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
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'session-select') {
      state.selectedSessionId = e.target.value || null;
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
