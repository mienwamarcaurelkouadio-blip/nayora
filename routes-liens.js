// Liens lisibles : /atelier-des-souvenirs au lieu de /boutique.html?id=1
const express = require("express");
const fs = require("fs/promises");
const path = require("path");

// "Atelier des Souvenirs" devient "atelier-des-souvenirs"
const creerLien = nom => String(nom)
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "") // enlève les accents
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

module.exports = function (connexion) {
    const router = express.Router();

    router.get("/:lien", async (req, res, next) => {
        if (req.params.lien.includes(".")) return next(); // ce sont des fichiers
        // Sans "/" final, sinon les images et scripts de la page ne se chargent pas
        if (req.path.endsWith("/")) return res.redirect(req.path.slice(0, -1));

        try {
            const [boutiques] = await connexion.promise().query(
                "SELECT id, nom FROM boutiques WHERE statut = 'active' ORDER BY id"
            );
            // Si deux boutiques ont le même nom, la plus ancienne garde le lien
            const boutique = boutiques.find(b => creerLien(b.nom) === creerLien(req.params.lien));
            if (!boutique) return next();

            const fichier = Number(boutique.id) === 2 ? "moodies.html" : "boutique.html";
            const page = await fs.readFile(path.join(__dirname, "public", fichier), "utf8");

            // La page apprend quelle boutique afficher
            res.send(page.replace("<head>", `<head>\n<script>window.BOUTIQUE_ID = "${Number(boutique.id)}";</script>`));
        } catch (erreur) {
            console.error("Lien boutique :", erreur.message);
            next();
        }
    });

    return router;
};
