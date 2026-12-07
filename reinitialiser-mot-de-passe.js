
require("dotenv").config();

const bcrypt = require("bcryptjs");
const connexion = require("./database");

async function reinitialiser() {
    let connection;

    try {
        // CHOISIS TON NOUVEAU MOT DE PASSE
        const nouveauMotDePasse = "SOGMienwa";

        connection = await connexion.promise().getConnection();

        // Retrouver le vendeur de Boutique Test
        const [vendeurs] = await connection.execute(`
            SELECT u.id, u.nom, u.email
            FROM utilisateurs u
            INNER JOIN boutiques b ON b.vendeur_id = u.id
            WHERE b.nom = ? AND u.role = 'vendeur'
        `, ["Boutique Test"]);

        if (vendeurs.length !== 1) {
            throw new Error(
                "Boutique Test introuvable ou plusieurs vendeurs associés."
            );
        }

        const vendeur = vendeurs[0];

        // Chiffrer le nouveau mot de passe
        const motDePasseHash = await bcrypt.hash(
            nouveauMotDePasse,
            10
        );

        // Mettre à jour uniquement ce vendeur
        await connection.execute(
            "UPDATE utilisateurs SET mot_de_passe = ? WHERE id = ?",
            [motDePasseHash, vendeur.id]
        );

        console.log("Mot de passe réinitialisé !");
        console.log("Boutique : Boutique Test");
        console.log("Email :", vendeur.email);
        console.log("Nouveau mot de passe :", nouveauMotDePasse);

    } catch (erreur) {
        console.error("Erreur :", erreur.message);
    } finally {
        if (connection) connection.release();
        await connexion.promise().end();
    }
}

reinitialiser();
