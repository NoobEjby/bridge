// Lokal persistens: IndexedDB med localStorage som fallback.
import { state } from './state.js';

const LS_KEY = 'bridge-pointregnskab-v1';
const DB_NAME = 'bridge-pointregnskab';
const STORE = 'state';
const LS_DIRTY = 'bridge-pointregnskab-dirty';

let idb = null;

function openIDB() {
  return new Promise(function (resolve, reject) {
    if (!('indexedDB' in window)) return reject(new Error('no-indexeddb'));
    let req;
    try { req = indexedDB.open(DB_NAME, 1); } catch (e) { return reject(e); }
    req.onupgradeneeded = function () {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = function () { resolve(req.result); };
    req.onerror = function () { reject(req.error); };
  });
}

export function persistLocal() {
  const json = JSON.stringify(state);
  try { localStorage.setItem(LS_KEY, json); } catch (e) { /* ignore */ }
  try {
    Promise.resolve().then(function () {
      return openIDB().then(function (db) {
        idb = db;
        const tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(json, 'state');
      });
    }).catch(function () { /* ignore */ });
  } catch (e) { /* ignore */ }
}

export function loadLocal() {
  return openIDB().then(function (db) {
    idb = db;
    return new Promise(function (resolve, reject) {
      let req;
      try {
        const tx = db.transaction(STORE, 'readonly');
        req = tx.objectStore(STORE).get('state');
      } catch (e) { return reject(e); }
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }).then(function (val) {
    if (val) return JSON.parse(val);
    return null;
  }).catch(function () {
    try {
      const ls = localStorage.getItem(LS_KEY);
      if (ls) return JSON.parse(ls);
    } catch (e) { /* ignore */ }
    return null;
  });
}

function markDirty() { try { localStorage.setItem(LS_DIRTY, '1'); } catch (e) { /* ignore */ } }
export function markSynced() { try { localStorage.removeItem(LS_DIRTY); } catch (e) { /* ignore */ } }
export function isDirty() { try { return localStorage.getItem(LS_DIRTY) === '1'; } catch (e) { return false; } }

// `afterSave` sættes fra main.js til at udløse skysynkronisering.
let afterSave = null;
export function setAfterSave(fn) { afterSave = fn; }

export function save() {
  persistLocal();
  markDirty();
  if (afterSave) afterSave();
}
