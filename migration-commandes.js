require("dotenv").config();
const db = require("./database");

async function migration() {
    const connexion = await db.promise().getConnection();

    try {
        await connexion.query(`
            CREATE TABLE IF NOT EXISTS commandes_boutiques (
                id INT NOT NULL AUTO_INCREMENT,
                commande_id INT NOT NULL,
                boutique_id INT NOT NULL,
                statut VARCHAR(30) NOT NULL DEFAULT 'En attente',
                date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                date_modification TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                    ON UPDATE CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY unique_commande_boutique (commande_id, boutique_id),
                KEY idx_cb_boutique (boutique_id),
                CONSTRAINT fk_cb_commande
                    FOREIGN KEY (commande_id) REFERENCES commandes(id),
                CONSTRAINT fk_cb_boutique
                    FOREIGN KEY (boutique_id) REFERENCES boutiques(id)
            )
        `);

        await connexion.query(`
            CREATE TABLE IF NOT EXISTS historique_commandes_boutiques (
                id INT NOT NULL AUTO_INCREMENT,
                commande_boutique_id INT NOT NULL,
                ancien_statut VARCHAR(30) DEFAULT NULL,
                nouveau_statut VARCHAR(30) NOT NULL,
                utilisateur_id INT DEFAULT NULL,
                date_modification TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                KEY idx_historique_cb (commande_boutique_id),
                CONSTRAINT fk_historique_cb
                    FOREIGN KEY (commande_boutique_id)
                    REFERENCES commandes_boutiques(id)
            )
        `);

        const [resultat] = await connexion.query(`
            INSERT IGNORE INTO commandes_boutiques
                (commande_id, boutique_id, statut)
            SELECT DISTINCT
                c.id,
                p.boutique_id,
                COALESCE(c.statut, 'En attente')
            FROM commandes c
            INNER JOIN details_commandes dc
                ON dc.commande_id = c.id
            INNER JOIN produits p
                ON p.id = dc.produit_id
            WHERE p.boutique_id IS NOT NULL
        `);

        console.log("Migration terminée !");
        console.log("Anciennes commandes associées :", resultat.affectedRows);

        const [verification] = await connexion.query(`
            SELECT COUNT(*) AS total FROM commandes_boutiques
        `);

        console.log("Total des associations commande-boutique :", verification[0].total);

    } catch (erreur) {
        console.error("Erreur migration :", erreur);
    } finally {
        connexion.release();
        db.end();
    }
}

migration();
