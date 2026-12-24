const db = require("./database");

const sql = `
ALTER TABLE commandes
ADD COLUMN reference_paiement VARCHAR(100) NULL,
ADD COLUMN statut_paiement VARCHAR(30) NOT NULL DEFAULT 'Non requis',
ADD COLUMN date_paiement TIMESTAMP NULL,
ADD COLUMN date_verification TIMESTAMP NULL
`;

db.query(sql, (err) => {
    if (err) {
        console.log("Erreur :", err.message);
    } else {
        console.log("Colonnes ajoutées avec succès !");
    }
    db.end();
});
