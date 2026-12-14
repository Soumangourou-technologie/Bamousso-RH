/**
 * Adresse publique du site, utilisée dans les liens des e-mails et le retour de paiement.
 * Prend FRONTEND_URL si elle est définie, sinon l'adresse officielle : ainsi les liens
 * restent valides même si la variable manque sur l'hébergeur.
 */
export const DEFAULT_FRONTEND_URL = 'https://bamousso.com';

export const frontendUrl = () =>
  (process.env.FRONTEND_URL?.trim() || DEFAULT_FRONTEND_URL).replace(/\/+$/, '');
