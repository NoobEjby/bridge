// Google-login (Firebase) – valgfri skysynkronisering.
// Udfyld FIREBASE_CONFIG for at aktivere. Uden config kører appen 100 % lokalt.
import { state, replaceState } from './state.js';
import { persistLocal, isDirty, markSynced } from './storage.js';

const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyAe_UcFWsRbFCfiew-Eeq8nsfsyq6uuOho',
  authDomain: 'bridge-f48c7.firebaseapp.com',
  projectId: 'bridge-f48c7',
  storageBucket: 'bridge-f48c7.firebasestorage.app',
  messagingSenderId: '724970547710',
  appId: '1:724970547710:web:1dbc488662dc35b3d5f8af'
};

const FIREBASE_ENABLED = !!(FIREBASE_CONFIG.apiKey && FIREBASE_CONFIG.projectId);

let fbApp = null;
let fbAuth = null;
let fbDb = null;
let cloudUid = null;

// `onCloudLoaded` sættes fra main.js, så cloud-data kan udløse en re-render.
let onCloudLoaded = null;
export function setOnCloudLoaded(fn) { onCloudLoaded = fn; }

export function initFirebase() {
  if (!FIREBASE_ENABLED || typeof firebase === 'undefined') return;
  try {
    fbApp = firebase.initializeApp(FIREBASE_CONFIG);
    fbAuth = firebase.auth();
    fbDb = firebase.firestore();
    fbAuth.onAuthStateChanged(onAuthChanged);
  } catch (e) {
    fbApp = fbAuth = fbDb = null;
  }
}

export function signInGoogle() {
  if (typeof firebase === 'undefined') { alert('Google-login kunne ikke indlæses (ingen internetforbindelse?).'); return; }
  if (!fbAuth) { alert('Google-login er ikke konfigureret endnu. Udfyld FIREBASE_CONFIG i filen.'); return; }
  const provider = new firebase.auth.GoogleAuthProvider();
  fbAuth.signInWithPopup(provider).catch(function (err) {
    alert('Login blev afbrudt eller fejlede: ' + ((err && err.message) ? err.message : err));
  });
}

export function signOutGoogle() {
  if (fbAuth) fbAuth.signOut();
}

function onAuthChanged(user) {
  cloudUid = user ? user.uid : null;
  updateLoginUI();
  if (user) loadCloudState();
}

function updateLoginUI() {
  const inBtn = document.getElementById('google-login-btn');
  const outBtn = document.getElementById('google-logout-btn');
  const status = document.getElementById('login-status');
  const user = fbAuth ? fbAuth.currentUser : null;
  if (!inBtn) return;
  if (user) {
    inBtn.classList.add('hidden');
    outBtn.classList.remove('hidden');
    if (status) status.textContent = 'Logget ind som ' + (user.displayName || user.email || 'Google-bruger');
  } else {
    inBtn.classList.remove('hidden');
    outBtn.classList.add('hidden');
    if (status) status.textContent = '';
  }
}

function loadCloudState() {
  if (!cloudUid || !fbDb) return;
  fbDb.collection('users').doc(cloudUid).get().then(function (snap) {
    if (snap.exists) {
      const data = snap.data();
      if (data && data.state) {
        if (isDirty()) {
          pushCloudState();
        } else {
          replaceState(data.state);
          persistLocal();
          if (onCloudLoaded) onCloudLoaded();
        }
      }
    } else {
      pushCloudState();
    }
  }).catch(function () { /* ignore */ });
}

function pushCloudState() {
  if (!cloudUid || !fbDb) return;
  try {
    fbDb.collection('users').doc(cloudUid).set({
      state: state,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    }, { merge: true }).then(function () { markSynced(); }).catch(function () { /* ignore */ });
  } catch (e) { /* ignore */ }
}

let cloudSaveTimer = null;
export function debounceCloudSave() {
  if (!cloudUid || !fbDb) return;
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(pushCloudState, 600);
}
