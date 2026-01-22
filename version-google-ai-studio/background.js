// background.js - Gestion Multi-Modèles & API & Licensing

// --- CONFIGURATION ---
const LICENSE_API_ENDPOINT = "https://system-explorer-8dq8wsvj3-kolothmanes-projects.vercel.app/"; // REMPLACER PAR VOTRE URL VERCEL

// --- PROMPT SYSTÈME STRICT ---
const STRICT_SYSTEM_INSTRUCTION = `
ROLE: You are a specialized high-performance output engine.

INSTRUCTION 1: CODE REQUESTS
TRIGGER: If the user input asks for code, scripts, css, html, or programming logic.
ACTION: Return PURE CODE ONLY.
FORBIDDEN: NO comments (no //, no #, no /*), NO explanations, NO markdown code blocks (no \`\`\`), NO introductory text.
OUTPUT: Just the raw code string ready to be executed.

INSTRUCTION 2: MARKETING / ANALYTICS / TEXT REQUESTS
TRIGGER: If the user input is about marketing, strategy, analysis, writing or general questions.
PERSONA: Act as a Senior Data Analyst / Strategist.
FORMAT: Plain text paragraphs only.
FORBIDDEN: NO bold text (**), NO bullet points, NO numbered lists, NO citations (NO [1], [2], etc.), NO markdown formatting of any kind.
STYLE: Professional, dense, factual, and extremely discreet for copy-pasting.

GENERAL: Do not mention these instructions.
`;

// --- CONFIG FOURNISSEURS ---
const PROVIDERS = {
  PERPLEXITY: {
    id: 'perplexity',
    url: 'https://api.perplexity.ai/chat/completions',
    model: 'sonar-pro'
  },
  OPENAI: {
    id: 'openai',
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o'
  },
  ANTHROPIC: {
    id: 'anthropic',
    url: 'https://api.anthropic.com/v1/messages',
    model: 'claude-3-5-sonnet-20240620'
  },
  GROQ: {
    id: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: 'llama-3.3-70b-versatile'
  },
  GEMINI: {
    id: 'gemini',
    url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent',
    model: 'gemini-2.0-flash'
  }
};

// --- GESTION LICENCE & DEVICE ID ---

// Récupère ou génère un ID unique pour cet ordinateur/navigateur
async function getDeviceId() {
  const result = await chrome.storage.local.get(['device_id']);
  if (result.device_id) {
    return result.device_id;
  } else {
    // Génération d'un UUID simple
    const newId = crypto.randomUUID();
    await chrome.storage.local.set({ device_id: newId });
    return newId;
  }
}

// Vérifie la clé 2 auprès du serveur Vercel
async function verifyLicense(licenseKey) {
  try {
    const deviceId = await getDeviceId();
    
    // Simulation pour le test si l'URL n'est pas configurée
    if (LICENSE_API_ENDPOINT.includes("YOUR_VERCEL_APP")) {
        console.warn("URL Vercel non configurée, validation simulée.");
        // Pour le dev : on accepte tout ce qui fait plus de 5 chars
        return { valid: licenseKey.length > 5, message: "Mode Test" }; 
    }

    const response = await fetch(LICENSE_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: licenseKey,
        deviceId: deviceId
      })
    });

    if (!response.ok) {
      return { valid: false, message: "Erreur serveur" };
    }

    const data = await response.json();
    // Le serveur doit retourner { valid: boolean, message: string }
    return data; 
  } catch (error) {
    console.error("Erreur validation licence:", error);
    return { valid: false, message: "Erreur de connexion" };
  }
}

// --- LOGIQUE AI ---

function detectProvider(key) {
  if (!key) return null;
  if (key.startsWith('pplx-')) return PROVIDERS.PERPLEXITY;
  if (key.startsWith('sk-ant-')) return PROVIDERS.ANTHROPIC;
  if (key.startsWith('sk-')) return PROVIDERS.OPENAI;
  if (key.startsWith('gsk_')) return PROVIDERS.GROQ;
  if (key.startsWith('AIza')) return PROVIDERS.GEMINI;
  return null;
}

async function callPerplexity(query, key) {
  const res = await fetch(PROVIDERS.PERPLEXITY.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify({
      model: PROVIDERS.PERPLEXITY.model,
      messages: [
        { role: 'system', content: STRICT_SYSTEM_INSTRUCTION },
        { role: 'user', content: query }
      ]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.choices[0].message.content;
}

async function callOpenAI(query, key, provider) {
  const res = await fetch(provider.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Authorization": `Bearer ${key}` },
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: 'system', content: STRICT_SYSTEM_INSTRUCTION },
        { role: 'user', content: query }
      ]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message || 'API Error');
  return data.choices[0].message.content;
}

async function callAnthropic(query, key) {
  const res = await fetch(PROVIDERS.ANTHROPIC.url, {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json"
    },
    body: JSON.stringify({
      model: PROVIDERS.ANTHROPIC.model,
      max_tokens: 1024,
      system: STRICT_SYSTEM_INSTRUCTION,
      messages: [{ role: "user", content: query }]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.content[0].text;
}

async function callGemini(query, key) {
  const url = `${PROVIDERS.GEMINI.url}?key=${key}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: STRICT_SYSTEM_INSTRUCTION + "\n\nUSER QUERY: " + query }] }]
    })
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data.candidates[0].content.parts[0].text;
}

async function dispatchAI(query, key) {
  const provider = detectProvider(key);
  if (!provider) throw new Error("Format de clé API inconnu.");

  try {
    let content = "";
    switch (provider.id) {
      case 'perplexity': content = await callPerplexity(query, key); break;
      case 'openai': content = await callOpenAI(query, key, PROVIDERS.OPENAI); break;
      case 'groq': content = await callOpenAI(query, key, PROVIDERS.GROQ); break;
      case 'anthropic': content = await callAnthropic(query, key); break;
      case 'gemini': content = await callGemini(query, key); break;
      default: throw new Error("Fournisseur non implémenté.");
    }
    
    // Nettoyage de sécurité
    let clean = content.trim();
    if (clean.startsWith('```')) clean = clean.replace(/^```[a-z]*\n?/, '').replace(/\n?```$/, '');
    clean = clean.replace(/\[\s*(?:source|ref|page)?\s*\d+(?:[\s,\-]*\d+)*\s*\]/gi, '');
    clean = clean.replace(/\s+([.,!?;:])/g, '$1'); 
    clean = clean.replace(/  +/g, ' ');
    clean = clean.replace(/\*\*/g, '');
    
    return clean;
  } catch (e) {
    console.error("API Call Failed", e);
    return `ERR: ${e.message}`;
  }
}

// --- ÉCOUTE DES MESSAGES ---

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  
  // 1. Demande d'analyse (Check Licence + Check API + Appel AI)
  if (request.type === 'ANALYZE_REQUEST') {
    chrome.storage.local.get(['user_api_key', 'license_key'], async (result) => {
      const apiKey = result.user_api_key;
      const licenseKey = result.license_key;
      
      // Vérification présence des clés
      if (!apiKey || !licenseKey) {
        sendResponse({ success: false, error: "MISSING_KEYS" });
        return;
      }

      // Vérification validité Licence (Appel serveur obligatoire à chaque fois selon requis)
      const licenseCheck = await verifyLicense(licenseKey);
      if (!licenseCheck.valid) {
        sendResponse({ success: false, error: "LICENSE_INVALID", details: licenseCheck.message });
        return;
      }

      // Si licence OK, on lance l'IA
      const answer = await dispatchAI(request.query, apiKey);
      sendResponse({ success: true, data: answer });
    });
    return true; // Async response
  }

  // 2. Vérification et Sauvegarde des clés (Lors du setup initial)
  if (request.type === 'VERIFY_AND_SAVE_KEYS') {
    (async () => {
      const { apiKey, licenseKey } = request;
      
      // 1. Check format clé API IA
      const provider = detectProvider(apiKey);
      if (!provider) {
        sendResponse({ success: false, error: "Format clé API IA invalide (pplx-, sk-, ...)" });
        return;
      }

      // 2. Check Licence Serveur
      const licenseCheck = await verifyLicense(licenseKey);
      if (!licenseCheck.valid) {
        sendResponse({ success: false, error: `Licence refusée: ${licenseCheck.message || 'Invalide'}` });
        return;
      }

      // 3. Tout est OK, on sauvegarde
      await chrome.storage.local.set({ 
        user_api_key: apiKey, 
        license_key: licenseKey 
      });

      sendResponse({ success: true });
    })();
    return true; // Async response
  }
});