document.addEventListener('DOMContentLoaded', () => {
  const apiKeyInput = document.getElementById('apiKey');
  const licKeyInput = document.getElementById('licenseKey');
  const btn = document.getElementById('save');
  const status = document.getElementById('status');

  // Charger les clés existantes
  chrome.storage.local.get(['user_api_key', 'license_key'], (result) => {
    if (result.user_api_key) apiKeyInput.value = result.user_api_key;
    if (result.license_key) licKeyInput.value = result.license_key;
    
    if (result.user_api_key && result.license_key) {
      status.innerText = "Système prêt.";
      status.style.color = "#10b981";
    }
  });

  // Sauvegarder avec vérification
  btn.addEventListener('click', () => {
    const k1 = apiKeyInput.value.trim();
    const k2 = licKeyInput.value.trim();

    if (!k1 || !k2) {
      status.innerText = "Les deux clés sont requises.";
      status.style.color = "#ef4444";
      return;
    }

    btn.disabled = true;
    btn.innerText = "Vérification...";
    status.innerText = "";

    // On passe par le background pour vérifier la licence
    chrome.runtime.sendMessage({
      type: 'VERIFY_AND_SAVE_KEYS',
      apiKey: k1,
      licenseKey: k2
    }, (response) => {
      btn.disabled = false;
      btn.innerText = "Vérifier & Sauvegarder";

      if (response && response.success) {
        status.innerText = "Activation réussie !";
        status.style.color = "#10b981";
        setTimeout(() => window.close(), 1000);
      } else {
        status.innerText = response.error || "Erreur activation.";
        status.style.color = "#ef4444";
      }
    });
  });
});