// Commission de NAYORA sur les ventes livrées (hors frais de livraison).
// Elle est déduite de la part du vendeur : le client ne paie rien de plus.
// Attention : modifier ce taux recalcule aussi les anciennes ventes.
const TAUX_COMMISSION = 0.05;

const calculerCommission = montant =>
    Math.round(Number(montant) * TAUX_COMMISSION);

module.exports = { TAUX_COMMISSION, calculerCommission };
