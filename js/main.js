// Indgangspunkt: samler modulerne og starter appen.
import { replaceState } from './state.js';
import { loadLocal, persistLocal, setAfterSave } from './storage.js';
import { initFirebase, debounceCloudSave, setOnCloudLoaded } from './firebase.js';
import { renderAll, initUI } from './ui.js';

// Lokal gemning udløser også skysynkronisering (når brugeren er logget ind).
setAfterSave(debounceCloudSave);

// Når cloud-data hentes, skal brugergrænsefladen tegnes igen.
setOnCloudLoaded(renderAll);

window.addEventListener('beforeunload', function () {
  persistLocal();
});

initUI();

(async function init() {
  try {
    const loaded = await loadLocal();
    if (loaded) replaceState(loaded);
  } catch (e) {
    /* behold tom tilstand */
  }
  renderAll();
  initFirebase();
})();
