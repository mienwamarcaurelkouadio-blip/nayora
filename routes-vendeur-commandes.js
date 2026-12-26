const { calculerCommission } = require("./commission");

const express = require("express");

module.exports = function (connexion, verifierVendeur) {
    const router = express.Router();
    const db = connexion.promise();

    const STATUTS = [
        "En attente",
        "En préparation",
        "Prête",
        "Livrée",
        "Annulée"
    ];

    // =====================================
    // MES COMMANDES
    // =====================================

   router.get("/commandes" , verifierVendeur, async (req, res) => {
        try {
            const vendeurId = req.session.utilisateur.id;
            const statut = req.query.statut || "";
            const recherche = (req.query.recherche || "").trim();

            let conditions = ["b.vendeur_id = ?"];
            let valeurs = [vendeurId];

            if (statut && STATUTS.includes(statut)) {
                conditions.push("cb.statut = ?");
                valeurs.push(statut);
            }

            if (recherche) {
                conditions.push(
                    "(CAST(c.id AS CHAR) LIKE ? OR c.nom_client LIKE ? OR c.telephone LIKE ?)"
                );

                const terme = `%${recherche}%`;
                valeurs.push(terme, terme, terme);
            }

            const sql = `
                SELECT
                    cb.id AS commande_boutique_id,
                    cb.statut AS statut_boutique,
                    cb.date_creation AS date_creation_boutique,
                    c.id AS commande_id,
                    c.nom_client,
c.telephone,
c.adresse,
c.photo_personnalisee_url,
c.taille_cadre,

                    c.date_commande,
                    c.mode_reception,
                    c.mode_paiement,
                    c.total AS total_global,
                    dc.quantite,
                    dc.prix_unitaire,
                    p.id AS produit_id,
                    p.nom AS produit_nom,
                    p.image AS produit_image
                FROM commandes_boutiques cb
                INNER JOIN boutiques b
                    ON b.id = cb.boutique_id
                INNER JOIN commandes c
                    ON c.id = cb.commande_id
                INNER JOIN details_commandes dc
                    ON dc.commande_id = c.id
                INNER JOIN produits p
                    ON p.id = dc.produit_id
                   AND p.boutique_id = cb.boutique_id
                WHERE ${conditions.join(" AND ")}
                ORDER BY c.date_commande DESC, c.id DESC
            `;

            const [lignes] = await db.query(sql, valeurs);
            const commandes = new Map();

            for (const ligne of lignes) {
                if (!commandes.has(ligne.commande_id)) {
                    commandes.set(ligne.commande_id, {
                        id: ligne.commande_id,
                        commande_boutique_id: ligne.commande_boutique_id,
                        nom_client: ligne.nom_client,
                        telephone: ligne.telephone,
                        adresse: ligne.adresse,
                        photo_personnalisee_url: ligne.photo_personnalisee_url,
taille_cadre: ligne.taille_cadre,
                        date_commande: ligne.date_commande,
                        mode_reception: ligne.mode_reception,
                        mode_paiement: ligne.mode_paiement,
                        statut: ligne.statut_boutique,
                        produits: [],
                        total_boutique: 0
                    });
                }

                const commande = commandes.get(ligne.commande_id);
                const prix = Number(ligne.prix_unitaire);
                const quantite = Number(ligne.quantite);

                commande.produits.push({
                    id: ligne.produit_id,
                    nom: ligne.produit_nom,
                    image: ligne.produit_image,
                    quantite,
                    prix_unitaire: prix,
                    sous_total: prix * quantite
                });

                commande.total_boutique += prix * quantite;
            }

            res.json([...commandes.values()]);

        } catch (erreur) {
            console.error("Commandes vendeur :", erreur);

            res.status(500).json({
                message: "Impossible de charger vos commandes."
            });
        }
    });

    // =====================================
    // DETAIL ET HISTORIQUE D'UNE COMMANDE
    // =====================================

    router.get("/commandes/:id", verifierVendeur, async (req, res) => {
        try {
            const commandeId = Number(req.params.id);
            const vendeurId = req.session.utilisateur.id;

            if (!Number.isInteger(commandeId) || commandeId <= 0) {
                return res.status(400).json({
                    message: "Identifiant de commande invalide."
                });
            }

            const [lignes] = await db.query(`
                SELECT
                    cb.id AS commande_boutique_id,
                    cb.statut,
                    c.id,
                    c.nom_client,
                    c.telephone,
                    c.adresse,
                    c.date_commande,
                    c.photo_personnalisee_url,
c.taille_cadre,
                    c.mode_reception,
                    c.mode_paiement,
                    p.id AS produit_id,
                    p.nom AS produit_nom,
                    p.image,
                    dc.quantite,
                    dc.prix_unitaire
                FROM commandes_boutiques cb
                INNER JOIN boutiques b
                    ON b.id = cb.boutique_id
                INNER JOIN commandes c
                    ON c.id = cb.commande_id
                INNER JOIN details_commandes dc
                    ON dc.commande_id = c.id
                INNER JOIN produits p
                    ON p.id = dc.produit_id
                   AND p.boutique_id = cb.boutique_id
                WHERE cb.commande_id = ?
                  AND b.vendeur_id = ?
            `, [commandeId, vendeurId]);

            if (lignes.length === 0) {
                return res.status(404).json({
                    message: "Commande introuvable dans votre boutique."
                });
            }

            const premiere = lignes[0];

            const commande = {
                id: premiere.id,
                commande_boutique_id: premiere.commande_boutique_id,
                nom_client: premiere.nom_client,
                telephone: premiere.telephone,
                adresse: premiere.adresse,
                photo_personnalisee_url: premiere.photo_personnalisee_url,
taille_cadre: premiere.taille_cadre,
                date_commande: premiere.date_commande,
                mode_reception: premiere.mode_reception,
                mode_paiement: premiere.mode_paiement,
                statut: premiere.statut,
                produits: [],
                total_boutique: 0
            };

            for (const ligne of lignes) {
                const prix = Number(ligne.prix_unitaire);
                const quantite = Number(ligne.quantite);

                commande.produits.push({
                    id: ligne.produit_id,
                    nom: ligne.produit_nom,
                    image: ligne.image,
                    quantite,
                    prix_unitaire: prix,
                    sous_total: prix * quantite
                });

                commande.total_boutique += prix * quantite;
            }

            const [historique] = await db.query(`
                SELECT
                    h.ancien_statut,
                    h.nouveau_statut,
                    h.date_modification,
                    u.nom AS utilisateur
                FROM historique_commandes_boutiques h
                LEFT JOIN utilisateurs u
                    ON u.id = h.utilisateur_id
                WHERE h.commande_boutique_id = ?
                ORDER BY h.date_modification DESC
            `, [premiere.commande_boutique_id]);

            res.json({
                commande,
                historique
            });

        } catch (erreur) {
            console.error("Détail commande vendeur :", erreur);

            res.status(500).json({
                message: "Impossible de charger cette commande."
            });
        }
    });

    // =====================================
    // MODIFIER LE STATUT D'UNE COMMANDE
    // =====================================

    router.put("/commandes/:id/statut", verifierVendeur, async (req, res) => {
        const commandeId = Number(req.params.id);
        const nouveauStatut = req.body.statut;
        const vendeurId = req.session.utilisateur.id;

        if (
            !Number.isInteger(commandeId) ||
            commandeId <= 0 ||
            !STATUTS.includes(nouveauStatut)
        ) {
            return res.status(400).json({
                message: "Commande ou statut invalide."
            });
        }

        let connection;

        try {
            connection = await db.getConnection();

            await connection.beginTransaction();

            const [associations] = await connection.query(`
                SELECT
                    cb.id,
                    cb.statut
                FROM commandes_boutiques cb
                INNER JOIN boutiques b
                    ON b.id = cb.boutique_id
                WHERE cb.commande_id = ?
                  AND b.vendeur_id = ?
                FOR UPDATE
            `, [commandeId, vendeurId]);

            if (associations.length === 0) {
                await connection.rollback();

                return res.status(404).json({
                    message: "Cette commande n'appartient pas à votre boutique."
                });
            }

            const association = associations[0];
            const ancienStatut = association.statut;

            if (ancienStatut === nouveauStatut) {
                await connection.rollback();

                return res.json({
                    message: "Cette commande possède déjà ce statut."
                });
            }

            // Mise à jour du statut de la boutique
            await connection.query(`
                UPDATE commandes_boutiques
                SET statut = ?
                WHERE id = ?
            `, [nouveauStatut, association.id]);

            // Enregistrement de l'historique
            await connection.query(`
                INSERT INTO historique_commandes_boutiques
                    (
                        commande_boutique_id,
                        ancien_statut,
                        nouveau_statut,
                        utilisateur_id
                    )
                VALUES (?, ?, ?, ?)
            `, [
                association.id,
                ancienStatut,
                nouveauStatut,
                vendeurId
            ]);

            // Recalcul du statut global de la commande
            const [statuts] = await connection.query(`
                SELECT statut
                FROM commandes_boutiques
                WHERE commande_id = ?
            `, [commandeId]);

            const liste = statuts.map(item => item.statut);

            let statutGlobal = "En attente";

            if (liste.every(s => s === "Livrée")) {
                statutGlobal = "Livrée";

            } else if (liste.every(s => s === "Annulée")) {
                statutGlobal = "Annulée";

            } else if (liste.includes("En préparation")) {
                statutGlobal = "En préparation";

            } else if (liste.includes("En attente")) {
                statutGlobal = "En attente";

            } else if (liste.includes("Prête")) {
                statutGlobal = "Prête";
            }

            await connection.query(
                "UPDATE commandes SET statut = ? WHERE id = ?",
                [statutGlobal, commandeId]
            );

            await connection.commit();

            res.json({
                message: "Statut de votre commande mis à jour.",
                statut: nouveauStatut,
                statut_global: statutGlobal
            });

        } catch (erreur) {
            if (connection) {
                await connection.rollback();
            }

            console.error("Modification statut vendeur :", erreur);

            res.status(500).json({
                message: "Impossible de modifier le statut."
            });

        } finally {
            if (connection) {
                connection.release();
            }
        }
    });

    // =====================================
    // STATISTIQUES DU VENDEUR
    // =====================================

    router.get("/statistiques-commandes", verifierVendeur, async (req, res) => {
        try {
            const vendeurId = req.session.utilisateur.id;

            const [resultats] = await db.query(`
                SELECT
                    COUNT(DISTINCT cb.commande_id) AS total_commandes,

                    COUNT(DISTINCT CASE
                        WHEN cb.statut = 'En attente'
                        THEN cb.commande_id
                    END) AS en_attente,

                    COUNT(DISTINCT CASE
                        WHEN cb.statut = 'En préparation'
                        THEN cb.commande_id
                    END) AS en_preparation,

                    COUNT(DISTINCT CASE
                        WHEN cb.statut = 'Prête'
                        THEN cb.commande_id
                    END) AS pretes,

                    COUNT(DISTINCT CASE
                        WHEN cb.statut = 'Livrée'
                        THEN cb.commande_id
                    END) AS livrees,

                    COUNT(DISTINCT CASE
                        WHEN cb.statut = 'Annulée'
                        THEN cb.commande_id
                    END) AS annulees,

                    COALESCE(
                        SUM(
                            CASE
                                WHEN cb.statut = 'Livrée'
                                THEN COALESCE(t.total_boutique, 0)
                                ELSE 0
                            END
                        ), 0
                    ) AS chiffre_affaires

                FROM commandes_boutiques cb

                INNER JOIN boutiques b
                    ON b.id = cb.boutique_id

                LEFT JOIN (
                    SELECT
                        dc.commande_id,
                        p.boutique_id,
                        SUM(
                            dc.quantite * dc.prix_unitaire
                        ) AS total_boutique

                    FROM details_commandes dc

                    INNER JOIN produits p
                        ON p.id = dc.produit_id

                    GROUP BY
                        dc.commande_id,
                        p.boutique_id
                ) t
                    ON t.commande_id = cb.commande_id
                    AND t.boutique_id = cb.boutique_id

                WHERE b.vendeur_id = ?
            `, [vendeurId]);

            res.json({
                ...resultats[0],
                commission: calculerCommission(resultats[0].chiffre_affaires)
            });

        } catch (erreur) {
            console.error("Statistiques vendeur :", erreur);

            res.status(500).json({
                message: "Impossible de charger vos statistiques."
            });
        }
    });

    // =====================================
    // EXPORT DU ROUTER
    // =====================================

    return router;
};
