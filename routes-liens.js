// Liens lisibles : /atelier-des-souvenirs au lieu de /boutique.html?id=1
const express = require("express");
const fs = require("fs/promises");
const path = require("path");

// Adresses du site : une boutique appelée « Connexion » ne peut pas les prendre.
const RESERVES = [
    "admin", "api", "boutique", "commande", "connexion", "connexion-client",
    "connexion-vendeur", "devenir-vendeur", "inscription", "nayora", "panier",
    "suivi-commande", "test", "vendeur"
];

// "Cœur d'Été" devient "coeur-d-ete"
const creerLien = nom => String(nom)
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // enlève les accents
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// Lien avec le numéro de la boutique : il est toujours unique.
const lienNumerote = boutique =>
    `${creerLien(boutique.nom) || "boutique"}-${boutique.id}`;

// À quelle boutique mène ce lien ?
// Si plusieurs boutiques ont le même nom, la plus ancienne garde le lien simple.
function trouverBoutique(boutiques, lien) {
    if (!lien) return undefined;

    const parNumero = boutiques.find(b => lienNumerote(b) === lien);
    if (parNumero || RESERVES.includes(lien)) return parNumero;

    return boutiques.find(b => creerLien(b.nom) === lien);
}

module.exports = function (connexion) {
    const router = express.Router();

    // De la plus ancienne à la plus récente. Les boutiques suspendues sont lues
    // aussi : leur lien ne doit pas passer à une autre boutique entre-temps.
    async function lireBoutiques() {
        const [boutiques] = await connexion.promise().query(
            "SELECT id, nom, statut FROM boutiques ORDER BY date_creation, id"
        );
        return boutiques;
    }

    // Lien à donner au vendeur : le nom seul s'il est libre, sinon avec le numéro.
    async function lienDeLaBoutique(id) {
        if (!id) return null;

        try {
            const boutiques = await lireBoutiques();
            const boutique = boutiques.find(b => b.id === id);
            if (boutique?.statut !== "active") return null;

            const lien = creerLien(boutique.nom);
            return trouverBoutique(boutiques, lien) === boutique
                ? lien
                : lienNumerote(boutique);
        } catch (erreur) {
            // Une panne ici ne doit pas bloquer tout l'espace vendeur.
            console.error("Lien boutique :", erreur.message);
            return null;
        }
    }

    router.get("/:lien", async (req, res, next) => {
        if (req.params.lien.includes(".")) return next(); // ce sont des fichiers
        // Sans "/" final, sinon les images et scripts de la page ne se chargent pas
        if (req.path.endsWith("/")) return res.redirect(req.path.slice(0, -1));

        try {
            const boutique = trouverBoutique(await lireBoutiques(), creerLien(req.params.lien));
            if (boutique?.statut !== "active") return next();

            const fichier = boutique.id === 2 ? "moodies.html" : "boutique.html";
            const page = await fs.readFile(path.join(__dirname, "public", fichier), "utf8");

            // La page apprend quelle boutique afficher
            res.send(page.replace("<head>", `<head>\n<script>window.BOUTIQUE_ID = "${boutique.id}";</script>`));
        } catch (erreur) {
            console.error("Lien boutique :", erreur.message);
            next();
        }
    });

    return { router, lienDeLaBoutique };
};
