require("dotenv").config();
const connexion = require("./database");

connexion.query("SHOW TABLES", (erreur, resultats) => {
    if (erreur) {
        console.error("Erreur :", erreur.message);
    } else {
        console.log("\n=== TABLES DE LA BASE DE DONNÉES ===\n");
        console.table(resultats);
    }

    connexion.end();
});