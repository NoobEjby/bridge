// Fil-eksport: ægte .xlsx (SpreadsheetML i ZIP) samt JSON-sikkerhedskopi.
import {
  state, selectedSession, selectedTournament, sessionTotals, sortedSessions, pairById, sessionPairIds,
  sessionsInTournament, tournamentColumnIds, sessionTotalsForColumns, totalsForSessions
} from './state.js';
import { displayPair, fmtDate, todayISO } from './utils.js';

const CRC_TABLE = (function () {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function buildZip(files) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  const d = new Date();
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (Math.floor(d.getSeconds() / 2));
  const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

  files.forEach(function (f) {
    const nameBytes = encoder.encode(f.name);
    const data = f.data;
    const crc = crc32(data);

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // UTF-8
    local.setUint16(8, 0, true);      // stored
    local.setUint16(10, dosTime, true);
    local.setUint16(12, dosDate, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    local.setUint16(28, 0, true);
    localParts.push(new Uint8Array(local.buffer), nameBytes, data);

    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    central.setUint16(6, 20, true);
    central.setUint16(8, 0x0800, true);
    central.setUint16(10, 0, true);
    central.setUint16(12, dosTime, true);
    central.setUint16(14, dosDate, true);
    central.setUint32(16, crc, true);
    central.setUint32(20, data.length, true);
    central.setUint32(24, data.length, true);
    central.setUint16(28, nameBytes.length, true);
    central.setUint16(30, 0, true);
    central.setUint16(32, 0, true);
    central.setUint16(34, 0, true);
    central.setUint16(36, 0, true);
    central.setUint32(38, f.name.slice(-1) === '/' ? 0x10 : 0, true);
    central.setUint32(42, offset, true);
    centralParts.push(new Uint8Array(central.buffer), nameBytes);

    offset += 30 + nameBytes.length + data.length;
  });

  const centralSize = centralParts.reduce(function (s, p) { return s + p.length; }, 0);
  const eocd = new DataView(new ArrayBuffer(22));
  eocd.setUint32(0, 0x06054b50, true);
  eocd.setUint16(4, 0, true);
  eocd.setUint16(6, 0, true);
  eocd.setUint16(8, files.length, true);
  eocd.setUint16(10, files.length, true);
  eocd.setUint32(12, centralSize, true);
  eocd.setUint32(16, offset, true);
  eocd.setUint16(20, 0, true);

  const totalSize = localParts.reduce(function (s, p) { return s + p.length; }, 0) + centralSize + 22;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  localParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
  centralParts.forEach(function (p) { out.set(p, pos); pos += p.length; });
  out.set(new Uint8Array(eocd.buffer), pos);
  return out;
}

function xmlEsc(s) {
  return String(s == null ? '' : s).replace(/[<>&"']/g, function (c) {
    return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c];
  });
}

function colLetter(i) {
  let s = '';
  i = i + 1;
  while (i > 0) {
    i--;
    s = String.fromCharCode(65 + (i % 26)) + s;
    i = Math.floor(i / 26);
  }
  return s;
}

function fmtNum(v) {
  const n = Number(v);
  if (!isFinite(n)) return '0';
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(2)));
}

function cellXml(cell, ref) {
  if (cell == null) return '';
  if (cell.f != null) {
    return '<c r="' + ref + '" s="1"><f>' + xmlEsc(cell.f) + '</f><v>' + fmtNum(cell.v) + '</v></c>';
  }
  if (cell.t === 'n') {
    return '<c r="' + ref + '" s="1"><v>' + fmtNum(cell.v) + '</v></c>';
  }
  return '<c r="' + ref + '" t="inlineStr"><is><t xml:space="preserve">' + xmlEsc(String(cell.v == null ? '' : cell.v)) + '</t></is></c>';
}

function sheetXml(rows) {
  const parts = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'];
  rows.forEach(function (cells, ri) {
    parts.push('<row r="' + (ri + 1) + '">');
    cells.forEach(function (cell, ci) {
      if (cell == null) return;
      parts.push(cellXml(cell, colLetter(ci) + (ri + 1)));
    });
    parts.push('</row>');
  });
  parts.push('</sheetData></worksheet>');
  return parts.join('');
}

function sanitizeSheetName(s) {
  return String(s).replace(/[\[\]:*?/\\]/g, '').slice(0, 31) || 'Ark';
}

function sanitizeFilename(s) {
  return String(s).replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim() || 'fil';
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
}

function generateXlsx(sheetName, rows) {
  generateMultiSheetXlsx(
    [{ name: sanitizeSheetName(sheetName), rows: rows }],
    sanitizeFilename(sheetName + '-' + todayISO()) + '.xlsx'
  );
}

function generateMultiSheetXlsx(sheets, filename) {
  const enc = function (s) { return new TextEncoder().encode(s); };
  const now = new Date().toISOString();
  const sheetCount = sheets.length;

  let xmlContentTypes = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>';
  for (let i = 1; i <= sheetCount; i++) {
    xmlContentTypes += '<Override PartName="/xl/worksheets/sheet' + i + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>';
  }
  xmlContentTypes +=
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>' +
    '</Types>';

  const xmlRootRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>' +
    '</Relationships>';

  let sheetEntries = '';
  for (let i = 0; i < sheetCount; i++) {
    sheetEntries += '<sheet name="' + xmlEsc(sheets[i].name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>';
  }
  const xmlWorkbook = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets>' + sheetEntries + '</sheets>' +
    '</workbook>';

  let sheetRels = '';
  for (let i = 0; i < sheetCount; i++) {
    sheetRels += '<Relationship Id="rId' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>';
  }
  const xmlWorkbookRels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    sheetRels +
    '<Relationship Id="rId' + (sheetCount + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>';

  const xmlStyles = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<numFmts count="2"><numFmt numFmtId="164" formatCode="0"/><numFmt numFmtId="165" formatCode="0.00"/></numFmts>' +
    '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="3">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
    '<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>' +
    '</cellXfs>' +
    '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
    '</styleSheet>';

  const xmlCore = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
    '<dc:title>Bridge Pointregnskab</dc:title>' +
    '<dc:creator>Bridge Pointregnskab</dc:creator>' +
    '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created>' +
    '<dcterms:modified xsi:type="dcterms:W3CDTF">' + now + '</dcterms:modified>' +
    '</cp:coreProperties>';

  const xmlApp = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
    '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">' +
    '<Application>Bridge Pointregnskab</Application>' +
    '</Properties>';

  const files = [
    { name: 'docProps/', data: enc('') },
    { name: '_rels/', data: enc('') },
    { name: 'xl/', data: enc('') },
    { name: 'xl/_rels/', data: enc('') },
    { name: 'xl/worksheets/', data: enc('') },
    { name: '[Content_Types].xml', data: enc(xmlContentTypes) },
    { name: '_rels/.rels', data: enc(xmlRootRels) },
    { name: 'xl/workbook.xml', data: enc(xmlWorkbook) },
    { name: 'xl/_rels/workbook.xml.rels', data: enc(xmlWorkbookRels) },
    { name: 'xl/styles.xml', data: enc(xmlStyles) }
  ];

  for (let i = 0; i < sheetCount; i++) {
    files.push({ name: 'xl/worksheets/sheet' + (i + 1) + '.xml', data: enc(sheetXml(sheets[i].rows)) });
  }

  files.push(
    { name: 'docProps/core.xml', data: enc(xmlCore) },
    { name: 'docProps/app.xml', data: enc(xmlApp) }
  );

  const zip = buildZip(files);
  const blob = new Blob([zip], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  downloadBlob(blob, filename);
}

function pairLabel(id, i) {
  const pair = pairById(id);
  const name = pair ? displayPair(pair) + (pair.archived ? ' (slettet)' : '') : 'Ukendt par';
  return 'Par ' + (i + 1) + ': ' + name;
}

function sessionExportRows(s) {
  const ids = sessionPairIds(s);
  const nPairs = ids.length;
  const rounds = s.rounds || [];

  const rows = [];

  // Række 1: header
  const header = [{ t: 's', v: 'Runde' }];
  ids.forEach(function (id, i) { header.push({ t: 's', v: pairLabel(id, i) }); });
  header.push({ t: 's', v: 'Gennemsnit' });
  rows.push(header);

  // Runder: række 2..(n+1)
  rounds.forEach(function (round, r) {
    const row = [{ t: 's', v: 'Runde ' + (r + 1) }];
    let sum = 0;
    ids.forEach(function (_, p) {
      const v = round[p] == null ? 0 : round[p];
      sum += v;
      row.push({ t: 'n', v: v });
    });
    row.push({ t: 'n', v: nPairs > 0 ? sum / nPairs : 0 });
    rows.push(row);
  });

  // Tom række, så totalen lander to rækker under runderne
  rows.push([]);

  // Total række
  const totals = sessionTotals(s);
  const totalRow = [{ t: 's', v: 'Total' }];
  let totalSum = 0;
  ids.forEach(function (_, p) {
    totalSum += totals[p];
    totalRow.push({ t: 'n', v: totals[p] });
  });
  totalRow.push({ t: 'n', v: nPairs > 0 ? totalSum / nPairs : 0 });
  rows.push(totalRow);

  return rows;
}

function tournamentRows(t, ids) {
  const sessions = sortedSessions(sessionsInTournament(t.id));
  const rows = [];
  rows.push([{ t: 's', v: 'Turnering: ' + (t.name || 'Unavngiven turnering') }]);
  rows.push([{ t: 's', v: 'Spillesession' }].concat(ids.map(function (id, i) {
    return { t: 's', v: pairLabel(id, i) };
  })));
  sessions.forEach(function (s) {
    const st = sessionTotalsForColumns(s, ids);
    rows.push([{ t: 's', v: fmtDate(s.date) + (s.title ? ' – ' + s.title : '') }].concat(
      ids.map(function (_, p) { return { t: 'n', v: st[p] }; })
    ));
  });
  const totals = totalsForSessions(sessions, ids);
  rows.push([{ t: 's', v: 'Samlet total' }].concat(ids.map(function (_, p) {
    return { t: 'n', v: totals[p] };
  })));
  return rows;
}

export function exportSessionXlsx() {
  const s = selectedSession();
  if (!s) { alert('Opret eller vælg en spillesession først.'); return; }
  if (!sessionPairIds(s).length) { alert('Spillesessionen har ingen par.'); return; }
  generateXlsx('Spillesession', sessionExportRows(s));
}

export function exportOverviewXlsx() {
  const t = selectedTournament();
  if (!t) { alert('Vælg en turnering under fanen “Turneringer” først.'); return; }
  const ids = tournamentColumnIds(t);
  if (!ids.length) { alert('Turneringen har ingen par at eksportere.'); return; }
  generateXlsx('Oversigt', tournamentRows(t, ids));
}

export function exportTournamentXlsx() {
  const t = selectedTournament();
  if (!t) { alert('Vælg en turnering under fanen “Turneringer” først.'); return; }
  const ids = tournamentColumnIds(t);
  if (!ids.length) { alert('Turneringen har ingen par at eksportere.'); return; }
  const sessions = sortedSessions(sessionsInTournament(t.id));
  const sheets = [{ name: 'Oversigt', rows: tournamentRows(t, ids) }];
  const used = { 'oversigt': true };
  sessions.forEach(function (s) {
    const baseName = sanitizeSheetName((s.title && s.title.trim()) ? s.title.trim() : ('Session ' + fmtDate(s.date)));
    let name = baseName;
    let counter = 2;
    while (used[String(name).toLowerCase()]) {
      name = baseName + ' (' + counter + ')';
      counter++;
    }
    used[String(name).toLowerCase()] = true;
    sheets.push({ name: name, rows: sessionExportRows(s) });
  });
  generateMultiSheetXlsx(sheets, sanitizeFilename('turnering-' + (t.name || 'turnering')) + '-' + todayISO() + '.xlsx');
}

export function exportBackup() {
  const data = { app: 'bridge-pointregnskab', version: 1, savedAt: new Date().toISOString(), state: state };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  downloadBlob(blob, 'bridge-pointregnskab-backup-' + todayISO() + '.json');
}
