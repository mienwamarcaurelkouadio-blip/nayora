// Couleurs et style de chaque boutique.
const express = require("express");

const STYLES = ["elegant", "moderne", "colore"];

// Luminosité d'une couleur "#RRGGBB" : 0 = noir, 1 = blanc (formule du W3C).
function luminosite(couleur) {
    const [r, v, b] = [1, 3, 5].map(i => {
        const c = parseInt(couleur.slice(i, i + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * v + 0.0722 * b;
}

module.exports = function (connexion, verifierVendeur) {
    const router = express.Router();
    const db = connexion.promise();

    // Lecture publique
    router.get("/boutiques/:id/apparence", async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ message: "Identifiant invalide." });
        }

        try {
            const [lignes] = await db.query(
                `SELECT couleur_principale, couleur_fond, style
                 FROM apparence_boutiques WHERE boutique_id = ?`,
                [id]
            );
            res.json(lignes[0] || null);
        } catch (erreur) {
            // Table pas encore créée : la boutique garde son apparence normale.
            if (erreur.code !== "ER_NO_SUCH_TABLE") console.error("Apparence :", erreur.message);
            res.json(null);
        }
    });

    // Un vendeur ne peut modifier que SA boutique (trouvée grâce à sa session).
    router.put("/vendeur/apparence", verifierVendeur, async (req, res) => {
        const { couleur_principale: principale, couleur_fond: fond, style } = req.body;
        const hex = /^#[0-9a-f]{6}$/i;

        // Format strict : ces valeurs finissent dans le CSS de la page.
        if (!hex.test(principale) || !hex.test(fond) || !STYLES.includes(style)) {
            return res.status(400).json({ message: "Couleur ou style invalide." });
        }

        // Lisibilité : texte blanc sur les boutons, texte sombre sur le fond.
        if (luminosite(principale) > 0.18) {
            return res.status(400).json({ message: "Choisissez une couleur principale plus foncée." });
        }
        if (luminosite(fond) < 0.7) {
            return res.status(400).json({ message: "Choisissez une couleur de fond plus claire." });
        }

        try {
            const [resultat] = await db.query(
                `INSERT INTO apparence_boutiques
                    (boutique_id, couleur_principale, couleur_fond, style)
                 SELECT id, ?, ?, ? FROM boutiques WHERE vendeur_id = ?
                 ON DUPLICATE KEY UPDATE
                    couleur_principale = ?, couleur_fond = ?, style = ?`,
                [principale, fond, style, req.session.utilisateur.id, principale, fond, style]
            );

            // 0 ligne : aucune boutique, ou valeurs identiques aux précédentes
            const [boutiques] = resultat.affectedRows ? [[true]] : await db.query(
                "SELECT id FROM boutiques WHERE vendeur_id = ?",
                [req.session.utilisateur.id]
            );
            if (!boutiques.length) {
                return res.status(404).json({ message: "Aucune boutique trouvée." });
            }

            res.json({ message: "Apparence enregistrée !" });
        } catch (erreur) {
            console.error("Apparence :", erreur.message);
            res.status(500).json({ message: "Impossible d'enregistrer l'apparence pour le moment." });
        }
    });

    return router;
};
