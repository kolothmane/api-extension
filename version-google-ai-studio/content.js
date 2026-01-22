// content.js - Interface isolée et Logique Client

const SHADOW_HOST_ID = 'sys-explorer-host';
let shadowRoot = null;
let overlayEl = null;
let loaderEl = null;
let percentEl = null;
let isProcessing = false;

// --- DOM & STYLES ---

function ensureShadowDom() {
  let host = document.getElementById(SHADOW_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = SHADOW_HOST_ID;
    host.style.position = 'fixed';
    host.style.zIndex = '2147483647';
    host.style.top = '0';
    host.style.left = '0';
    host.style.width = '0';
    host.style.height = '0';
    host.style.pointerEvents = 'none';
    document.body.appendChild(host);
    shadowRoot = host.attachShadow({ mode: 'open' });
    injectStyles(shadowRoot);
    createUI(shadowRoot);
  }
  return shadowRoot;
}

function injectStyles(root) {
  const style = document.createElement('style');
  style.textContent = `
    :host { font-family: 'Segoe UI', system-ui, sans-serif; }
    
    .sys-overlay {
      position: fixed; top: 20px; right: 20px;
      width: 350px; background: #000; color: #ccc;
      border: 1px solid #333; border-radius: 6px;
      box-shadow: 0 10px 30px rgba(0,0,0,0.8);
      display: none; flex-direction: column;
      font-size: 13px; overflow: hidden;
      opacity: 0; transition: opacity 0.15s ease;
      pointer-events: auto;
    }
    .sys-overlay.visible { display: flex; opacity: 1; }
    
    .sys-body { position: relative; display: flex; flex-direction: column; }
    
    textarea {
      width: 100%; background: #0a0a0a; color: #e5e5e5; border: none;
      padding: 12px; min-height: 60px; resize: none; outline: none;
      font-family: inherit; box-sizing: border-box; display: block;
      font-size: 13px;
    }
    textarea::placeholder { color: #444; }
    
    .sys-result {
      padding: 12px; background: #111; border-top: 1px solid #222;
      font-family: 'Consolas', monospace; font-size: 12px; line-height: 1.4;
      max-height: 400px; overflow-y: auto; display: none; white-space: pre-wrap;
      color: #bbb;
    }
    
    .sys-footer {
        padding: 4px 12px; background: #080808; border-top: 1px solid #222;
        font-size: 10px; color: #555; text-align: right; display: none;
    }
    
    .sys-percent {
      position: absolute; top: 8px; right: 8px;
      font-family: monospace; font-size: 10px; color: #666;
      background: #000; padding: 2px 4px; border-radius: 3px;
      pointer-events: none; display: none; z-index: 10;
    }

    /* Input Clé API & Licence */
    .sys-key-container { padding: 15px; background: #0a0a0a; display: flex; flex-direction: column; gap: 10px; }
    .sys-key-label { font-size: 11px; color: #666; display: block; margin-bottom: 2px; font-weight: bold;}
    .sys-key-input { 
      width: 100%; background: #151515; border: 1px solid #333; 
      color: #fff; padding: 8px; font-size: 12px; border-radius: 4px; outline: none;
      box-sizing: border-box;
    }
    .sys-key-input:focus { border-color: #555; }
    .sys-btn {
      background: #222; color: #ddd; border: 1px solid #333;
      padding: 8px; cursor: pointer; border-radius: 4px; font-size: 11px;
      margin-top: 5px; transition: background 0.2s;
    }
    .sys-btn:hover { background: #333; }
    .sys-error-msg { color: #ef4444; font-size: 11px; margin-top: 5px; display: none; }

    /* Ghost Mode */
    .sys-ghost {
      position: fixed; bottom: 10px; right: 10px;
      font-family: monospace; font-size: 10px; color: #444;
      pointer-events: none; display: none;
    }
  `;
  root.appendChild(style);
}

function createUI(root) {
  overlayEl = document.createElement('div');
  overlayEl.className = 'sys-overlay';
  overlayEl.innerHTML = `
    <div class="sys-body" id="sys-content-area">
      <div id="sys-percent" class="sys-percent">0%</div>
      <textarea id="sys-input" placeholder="Entrez votre commande..."></textarea>
      <div id="sys-output" class="sys-result"></div>
      <div id="sys-status" class="sys-footer">COPIÉ</div>
    </div>
  `;
  
  loaderEl = document.createElement('div');
  loaderEl.className = 'sys-ghost';
  loaderEl.innerText = 'WAIT';
  
  root.appendChild(overlayEl);
  root.appendChild(loaderEl);

  const input = overlayEl.querySelector('#sys-input');
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      runQuery(input.value, 'overlay');
    }
    e.stopPropagation();
  });
  
  percentEl = overlayEl.querySelector('#sys-percent');
}

// --- LOGIQUE CLE API ---

async function checkApiKeys() {
  return new Promise(resolve => {
    chrome.storage.local.get(['user_api_key', 'license_key'], (res) => {
      // On a besoin des DEUX clés
      if (res.user_api_key && res.license_key) {
        resolve(true);
      } else {
        resolve(false);
      }
    });
  });
}

function showKeyInput(errorMessage = null) {
  const container = overlayEl.querySelector('#sys-content-area');
  
  // Sauvegarde état pour pas perdre ce que l'user tape si reload
  const existingApi = container.querySelector('#input-api')?.value || '';
  const existingLic = container.querySelector('#input-lic')?.value || '';

  container.innerHTML = `
    <div class="sys-key-container">
      <div style="text-align:center; color:#888; font-size:10px; margin-bottom:5px;">ACTIVATION REQUISE</div>
      
      <div>
        <span class="sys-key-label">CLÉ 1 : FOURNISSEUR IA</span>
        <input type="password" id="input-api" class="sys-key-input" placeholder="pplx-..., sk-..., AIza..." value="${existingApi}" />
      </div>

      <div>
        <span class="sys-key-label">CLÉ 2 : LICENCE ADMIN</span>
        <input type="password" id="input-lic" class="sys-key-input" placeholder="Licence Key (reçue via admin)" value="${existingLic}" />
      </div>

      <button id="btn-save" class="sys-btn">ACTIVER</button>
      <div id="error-msg" class="sys-error-msg"></div>
    </div>
  `;
  
  const btn = container.querySelector('#btn-save');
  const errDiv = container.querySelector('#error-msg');
  const inputApi = container.querySelector('#input-api');
  const inputLic = container.querySelector('#input-lic');

  if (errorMessage) {
    errDiv.innerText = errorMessage;
    errDiv.style.display = 'block';
  }

  // Focus sur le premier vide
  if (!existingApi) inputApi.focus();
  else inputLic.focus();

  const handleSave = async () => {
    const k1 = inputApi.value.trim();
    const k2 = inputLic.value.trim();

    if (k1.length < 5 || k2.length < 1) {
      errDiv.innerText = "Champs incomplets.";
      errDiv.style.display = 'block';
      return;
    }

    btn.innerText = "VÉRIFICATION...";
    btn.disabled = true;

    // Envoi au background pour validation
    try {
      const response = await chrome.runtime.sendMessage({
        type: 'VERIFY_AND_SAVE_KEYS',
        apiKey: k1,
        licenseKey: k2
      });

      if (response && response.success) {
        overlayEl.classList.remove('visible');
        setTimeout(() => {
          restoreMainUI(container);
          alert("Système activé avec succès.");
        }, 200);
      } else {
        btn.innerText = "RÉESSAYER";
        btn.disabled = false;
        errDiv.innerText = response.error || "Erreur inconnue";
        errDiv.style.display = 'block';
      }
    } catch (e) {
      btn.innerText = "ERREUR";
      btn.disabled = false;
      errDiv.innerText = "Erreur communication extension.";
      errDiv.style.display = 'block';
    }
  };

  btn.addEventListener('click', handleSave);
  
  // Allow Enter key submission
  const enterHandler = (e) => {
      if (e.key === 'Enter') handleSave();
  };
  inputApi.addEventListener('keydown', enterHandler);
  inputLic.addEventListener('keydown', enterHandler);
}

function restoreMainUI(container) {
    container.innerHTML = `
      <div id="sys-percent" class="sys-percent">0%</div>
      <textarea id="sys-input" placeholder="Entrez votre commande..."></textarea>
      <div id="sys-output" class="sys-result"></div>
      <div id="sys-status" class="sys-footer">COPIÉ</div>
    `;
    const txt = container.querySelector('#sys-input');
    txt.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
            ev.preventDefault();
            runQuery(txt.value, 'overlay');
        }
        ev.stopPropagation();
    });
    percentEl = container.querySelector('#sys-percent');
}

// --- LOGIQUE ANALYSE & CLIPBOARD ---

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch (err) {
    console.error("Erreur copie clipboard:", err);
    return false;
  }
}

async function runQuery(text, mode) {
  if (!text.trim() || isProcessing) return;
  
  isProcessing = true;
  const root = ensureShadowDom();
  const output = root.querySelector('#sys-output');
  const status = root.querySelector('#sys-status');
  
  // UI Setup
  if (mode === 'overlay') {
    percentEl.style.display = 'block';
    percentEl.innerText = '0%';
    output.style.display = 'none';
    status.style.display = 'none';
    simulateProgress(percentEl);
  } else {
    loaderEl.style.display = 'block';
    loaderEl.innerText = 'WAIT';
    simulateProgress(loaderEl);
  }

  try {
    // Appel Background
    const response = await chrome.runtime.sendMessage({
      type: 'ANALYZE_REQUEST',
      query: text
    });

    isProcessing = false;

    // Gestion erreur Clés manquantes
    if (!response.success && (response.error === 'MISSING_KEYS')) {
      if(mode === 'ghost') {
        loaderEl.style.display = 'none';
        const ov = shadowRoot.querySelector('.sys-overlay');
        ov.classList.add('visible');
      }
      showKeyInput();
      return;
    }

    // Gestion erreur Licence Invalide
    if (!response.success && response.error === 'LICENSE_INVALID') {
        if(mode === 'ghost') {
            loaderEl.style.display = 'none';
            const ov = shadowRoot.querySelector('.sys-overlay');
            ov.classList.add('visible');
        }
        showKeyInput(`Licence invalide: ${response.details || 'Expirée ou autre appareil'}`);
        return;
    }

    if (response.success) {
      await copyToClipboard(response.data);

      if (mode === 'overlay') {
        percentEl.style.display = 'none';
        output.innerText = response.data;
        output.style.display = 'block';
        
        status.innerText = "COPIÉ DANS LE PRESSE-PAPIERS";
        status.style.display = 'block';
        setTimeout(() => status.style.display = 'none', 3000);
      } else {
        // Ghost Mode
        loaderEl.innerText = 'COPIED';
        setTimeout(() => loaderEl.style.display = 'none', 1500);
      }
    } else {
      // Erreur API IA
      if (mode === 'overlay') {
        percentEl.style.display = 'none';
        output.innerText = "Erreur: " + (response.data || response.error || "Inconnue");
        output.style.display = 'block';
      } else {
        loaderEl.innerText = 'ERR';
        setTimeout(() => loaderEl.style.display = 'none', 2000);
      }
    }
  } catch (e) {
    isProcessing = false;
    if (mode === 'overlay') {
      percentEl.style.display = 'none';
      output.innerText = "Erreur critique communication.";
      output.style.display = 'block';
    } else {
      loaderEl.innerText = 'FAIL';
      setTimeout(() => loaderEl.style.display = 'none', 2000);
    }
  }
}

function simulateProgress(el) {
  let p = 0;
  if (el.dataset.int) clearInterval(el.dataset.int);
  
  const int = setInterval(() => {
    if (!isProcessing) {
      clearInterval(int);
      return;
    }
    p += Math.floor(Math.random() * 5) + 2;
    if (p > 95) p = 95;
    el.innerText = p + '%';
  }, 200);
  el.dataset.int = int;
}

// --- RACCOURCIS ---

window.addEventListener('keydown', async (e) => {
  // Panic Button (Ctrl/Meta)
  if (e.key === 'Control' || e.key === 'Meta') {
    if (shadowRoot) {
      const ov = shadowRoot.querySelector('.sys-overlay');
      if (ov) ov.classList.remove('visible');
    }
  }

  // ALT + P : Overlay / Selection
  if (e.altKey && e.code === 'KeyP') {
    e.preventDefault();
    e.stopPropagation();

    const root = ensureShadowDom();
    const overlay = root.querySelector('.sys-overlay');
    const input = root.querySelector('#sys-input');
    const output = root.querySelector('#sys-output');

    // Vérif des 2 Clés
    const hasKeys = await checkApiKeys();
    if (!hasKeys) {
      overlay.classList.add('visible');
      showKeyInput();
      return;
    }

    const selection = window.getSelection().toString().trim();

    if (selection) {
      // MODE SELECTION
      overlay.classList.add('visible');
      if (input) input.style.display = 'none';
      if (output) output.style.display = 'none';
      runQuery(selection, 'overlay');
    } else {
      // MODE MANUEL
      if (overlay.classList.contains('visible')) {
        overlay.classList.remove('visible');
      } else {
        overlay.classList.add('visible');
        // Restore UI if needed (in case previous was input)
        const container = overlay.querySelector('#sys-content-area');
        if (!container.querySelector('#sys-input')) {
            restoreMainUI(container);
        }
        
        const freshInput = overlay.querySelector('#sys-input');
        if (freshInput) {
          freshInput.style.display = 'block';
          freshInput.value = '';
          freshInput.focus();
        }
        if (output) output.style.display = 'none';
      }
    }
  }

  // ALT + O : Silent Mode
  if (e.altKey && e.code === 'KeyO') {
    e.preventDefault();
    e.stopPropagation();
    
    const hasKeys = await checkApiKeys();
    if (!hasKeys) {
      ensureShadowDom();
      const ov = shadowRoot.querySelector('.sys-overlay');
      ov.classList.add('visible');
      showKeyInput();
      return;
    }

    const selection = window.getSelection().toString().trim();
    if (selection) {
      ensureShadowDom();
      runQuery(selection, 'ghost');
    }
  }

  // ESC
  if (e.key === 'Escape') {
    if (shadowRoot) {
      const ov = shadowRoot.querySelector('.sys-overlay');
      if (ov) ov.classList.remove('visible');
    }
  }
}, true);