// Activité récente du site, pour les notifications de l'administration.
// Tout est lu dans les tables existantes : rien de nouveau à enregistrer.
const express = require("express");

const LIMITE = 30;

const SOURCES = [
    {
        type: "commande",
        sql: `SELECT id, date_commande AS date, nom_client, total
              FROM commandes ORDER BY id DESC LIMIT ${LIMITE}`,
        titre: "Nouvelle commande",
        texte: l => `#${l.id} de ${l.nom_client} : ${Number(l.total).toLocaleString("fr-FR")} FCFA`
    },
    {
        type: "boutique",
        sql: `SELECT id, date_creation AS date, nom
              FROM boutiques ORDER BY date_creation DESC LIMIT ${LIMITE}`,
        titre: "Nouvelle boutique",
        texte: l => l.nom
    },
    {
        type: "inscription",
        sql: `SELECT id, date_creation AS date, nom, role
              FROM utilisateurs ORDER BY date_creation DESC LIMIT ${LIMITE}`,
        titre: "Nouveau compte",
        texte: l => `${l.nom} (${l.role})`
    },
    {
        type: "statut",
        sql: `SELECT h.id, h.date_modification AS date, h.nouveau_statut, cb.commande_id, b.nom
              FROM historique_commandes_boutiques h
              INNER JOIN commandes_boutiques cb ON cb.id = h.commande_boutique_id
              INNER JOIN boutiques b ON b.id = cb.boutique_id
              ORDER BY h.date_modification DESC LIMIT ${LIMITE}`,
        titre: "Commande mise à jour",
        texte: l => `#${l.commande_id} (${l.nom}) : ${l.nouveau_statut}`
    }
];

module.exports = function (connexion, verifierAdmin) {
    const router = express.Router();

    router.get("/admin/activite", verifierAdmin, async (req, res) => {
        // Prolonge la session tant que le tableau de bord reste ouvert
        req.session.derniereActivite = Date.now();

        try {
            const listes = await Promise.all(SOURCES.map(async source => {
                const [lignes] = await connexion.promise().query(source.sql);
                return lignes.map(ligne => ({
                    cle: `${source.type}-${ligne.id}`,
                    type: source.type,
                    date: ligne.date,
                    titre: source.titre,
                    texte: source.texte(ligne)
                }));
            }));

            res.json(
                listes.flat()
                    .sort((a, b) => new Date(b.date) - new Date(a.date))
                    .slice(0, LIMITE)
            );
        } catch (erreur) {
            console.error("Activité :", erreur.message);
            res.status(500).json({ message: "Impossible de charger l'activité." });
        }
    });

    return router;
};
