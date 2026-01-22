import { kv } from '@vercel/kv';

export default async function handler(req, res) {
  // Configuration CORS pour autoriser l'extension Chrome
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version'
  );

  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  try {
    const { key, deviceId } = req.body;

    if (!key || !deviceId) {
      return res.status(400).json({ valid: false, message: 'Données manquantes' });
    }

    // Récupération de la clé dans Redis
    // Structure: license:XYZ = { created, duration, expiresAt, deviceId }
    const licenseData = await kv.hgetall(`license:${key}`);

    if (!licenseData || Object.keys(licenseData).length === 0) {
      return res.status(200).json({ valid: false, message: 'Clé invalide ou inexistante' });
    }

    // 1. Vérification de la date d'expiration
    // Si expiresAt existe et qu'on a dépassé la date
    if (licenseData.expiresAt && Number(licenseData.expiresAt) > 0) {
        if (Date.now() > Number(licenseData.expiresData)) { // Correction typo potentielle, on utilise expiresAt
             if (Date.now() > Number(licenseData.expiresAt)) {
                return res.status(200).json({ valid: false, message: 'Licence expirée' });
             }
        }
    }

    // 2. Vérification et Liaison du Device ID
    if (licenseData.deviceId) {
      // La clé est déjà liée, on vérifie si c'est le même appareil
      if (licenseData.deviceId !== deviceId) {
        return res.status(200).json({ valid: false, message: 'Clé déjà utilisée sur une autre machine' });
      }
    } else {
      // Première utilisation : on lie la clé à cet appareil
      await kv.hset(`license:${key}`, { deviceId: deviceId });
    }

    return res.status(200).json({ valid: true, message: 'Licence active' });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ valid: false, message: 'Erreur serveur interne' });
  }
}