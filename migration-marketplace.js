require("dotenv").config();

const db = require("./database").promise();

async function migration() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS utilisateurs (
                id INT NOT NULL AUTO_INCREMENT,
                nom VARCHAR(100) NOT NULL,
                email VARCHAR(150) NOT NULL,
                telephone VARCHAR(20) DEFAULT NULL,
                mot_de_passe VARCHAR(255) NOT NULL,
                role VARCHAR(20) NOT NULL DEFAULT 'client',
                date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY email (email)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS boutiques (
                id INT NOT NULL AUTO_INCREMENT,
                vendeur_id INT NOT NULL,
                nom VARCHAR(150) NOT NULL,
                description TEXT DEFAULT NULL,
                logo VARCHAR(255) DEFAULT NULL,
                statut VARCHAR(20) NOT NULL DEFAULT 'active',
                date_creation TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                PRIMARY KEY (id),
                UNIQUE KEY vendeur_id (vendeur_id),
                CONSTRAINT fk_boutiques_vendeur
                    FOREIGN KEY (vendeur_id)
                    REFERENCES utilisateurs(id)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        const [colonnes] = await db.query(
            "SHOW COLUMNS FROM produits LIKE 'boutique_id'"
        );

        if (colonnes.length === 0) {
            await db.query(`
                ALTER TABLE produits
                ADD COLUMN boutique_id INT NULL,
                ADD INDEX idx_produits_boutique_id (boutique_id),
                ADD CONSTRAINT fk_produits_boutique
                    FOREIGN KEY (boutique_id)
                    REFERENCES boutiques(id)
            `);
        }

        console.log("Migration NAYORA réussie !");
        console.log("Table utilisateurs créée.");
        console.log("Table boutiques créée.");
        console.log("Table produits adaptée.");

    } catch (erreur) {
        console.error("Erreur de migration :", erreur.message);
        process.exitCode = 1;
    } finally {
        await db.end();
    }
}

migration();