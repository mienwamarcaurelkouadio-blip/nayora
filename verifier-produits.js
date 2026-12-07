require("dotenv").config();

const connexion = require("./database");

async function verifierProduits() {
    try {
        const [produits] = await connexion.promise().query(`
            SELECT id, nom, boutique_id
            FROM produits
        `);

        console.table(produits);

    } catch (erreur) {
        console.error("Erreur :", erreur.message);

    } finally {
        connexion.end();
    }
}

verifierProduits();