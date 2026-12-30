export const reasons = [
  'Difficulté de prise en main', 'Fonctionnalités inadaptées', 'Problème technique',
  'Fonctionnalité manquante', 'Je n’ai plus besoin du service', 'Autre motif',
] as const;
export const labels = {
  REQUESTED: 'Demande reçue',
  APPROVED: 'Acceptée · remboursement en attente',
  REJECTED: 'Refusée',
  REFUNDED: 'Remboursement confirmé',
};
export const guaranteeDays = 14;
