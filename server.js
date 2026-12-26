
require("dotenv").config();
const bcrypt = require("bcryptjs");
const session = require("express-session");
const express = require("express");
const multer = require("multer");

const { Readable } = require("stream");
const cloudinary = require("cloudinary").v2;

const connexion = require("./database");
const { TAUX_COMMISSION, calculerCommission } = require("./commission");

const app = express();
app.use((req, res, next) => {
    console.log("ENTRÉE SERVEUR :", req.method, req.originalUrl);
    next();
});
// =================================
// CONFIGURATION CLOUDINARY
// =================================

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET
});

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 5 * 1024 * 1024
    },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith("image/")) {
            cb(null, true);
        } else {
            cb(new Error("Seules les images sont autorisées."));
        }
    }
});

function envoyerVersCloudinary(
    buffer,
    dossier = "nayora/photos-clients"
) {
    return new Promise((resolve, reject) => {
        const flux = cloudinary.uploader.upload_stream(
            {
                folder: dossier,
                resource_type: "image"
            },
            (erreur, resultat) => {
                if (erreur) return reject(erreur);
                resolve(resultat);
            }
        );

        Readable.from(buffer).pipe(flux);
    });
}
const port = 3001;
// =================================
// SESSION
// =================================

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        secure: false,
        sameSite: "lax",
        maxAge: 1000 * 60 * 60 * 2
    }
}));

app.use(express.json());

app.use((req, res, next) => {
    if (req.originalUrl.includes("/api/mon-compte")) {
        console.log("REQUÊTE REÇUE PAR LE SERVEUR :", req.originalUrl);
    }
    next();
});
// =================================
// VERIFICATION ADMIN
// =================================

function verifierAdmin(req, res, next) {

    if (!req.session.admin) {

        // Pour les requêtes API, renvoyer du JSON
        if (req.originalUrl.startsWith("/api/")) {
            return res.status(401).json({
                message: "Session administrateur expirée. Veuillez vous reconnecter."
            });
        }

        // Pour les pages HTML, conserver la redirection
        return res.redirect("/connexion");
    }

    next();
}


function verifierUtilisateur(req, res, next) {
    if (!req.session.utilisateur) {
        return res.status(401).json({
            message: "Veuillez vous connecter."
        });
    }

    next();
}

function verifierVendeur(req, res, next) {

    if (
        !req.session.utilisateur ||
        req.session.utilisateur.role !== "vendeur"
    ) {
        return res.status(403).json({
            message: "Accès réservé aux vendeurs."
        });
    }

    next();
}

// ROUTES DES COMMANDES VENDEUR
const routesVendeurCommandes = require("./routes-vendeur-commandes");

app.use("/api/vendeur", routesVendeurCommandes(connexion, verifierVendeur));

// COULEURS ET STYLE DES BOUTIQUES
app.use("/api", require("./routes-apparence")(connexion, verifierVendeur));

// ACTIVITÉ RÉCENTE (notifications de l'administration)
app.use("/api", require("./routes-activite")(connexion, verifierAdmin));

// LIENS LISIBLES DES BOUTIQUES (le routeur est branché tout en bas du fichier)
const liensBoutiques = require("./routes-liens")(connexion);

// =================================
// JOURNAL DES REQUETES
// =================================

app.use((req, res, next) => {
    console.log("REQUÊTE REÇUE :", req.method, req.url);
    next();
});

app.use((req, res, next) => {
    console.log("REQUÊTE REÇUE :", req.method, req.originalUrl);
    next();
});
app.use((req, res, next) => {
    if (req.path === "/admin-nayora.html") {
        return res.sendStatus(404);
    }

    next();
});

app.use(express.static("public", {
    index: false
}));

app.get("/", (req, res) => {
    res.sendFile(__dirname + "/public/index.html");
});
// =================================
// ENVOI DE PHOTO CLIENT
// =================================

app.post("/api/upload-photo", upload.single("photo"), async (req, res) => {
    console.log("ROUTE PHOTO ATTEINTE");
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Aucune photo reçue."
            });
        }

        const resultat = await envoyerVersCloudinary(req.file.buffer);

        return res.status(200).json({
            success: true,
            photoUrl: resultat.secure_url
        });

    } catch (erreur) {
        console.error("Erreur Cloudinary :", erreur);

        return res.status(500).json({
            message: "Échec de l'envoi de la photo."
        });
    }
});



// =================================
// ENVOI DES IMAGES DES PRODUITS
// =================================

// Réservé aux administrateurs et aux vendeurs connectés.
// La vérification passe AVANT multer : un inconnu n'envoie aucun fichier.
function verifierAdminOuVendeur(req, res, next) {
    if (req.session.admin) return next();
    return verifierVendeur(req, res, next);
}

app.post("/api/upload-produit", verifierAdminOuVendeur, upload.single("photo"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({
                message: "Aucune image sélectionnée."
            });
        }

        const resultat = await envoyerVersCloudinary(
    req.file.buffer,
    "nayora/produits"
);

        return res.status(200).json({
            success: true,
            photoUrl: resultat.secure_url
        });

    } catch (erreur) {
        console.error("Erreur upload produit :", erreur);

        return res.status(500).json({
            message: "Échec de l'envoi de l'image du produit."
        });
    }
});

// =============================

// =================================
// PERSONNALISATION DE LA BOUTIQUE VENDEUR
// =================================

app.put(
    "/api/vendeur/boutique",
    (req, res, next) => {
        console.log("SESSION PERSONNALISATION :", req.session.utilisateur);
        next();
    },
    verifierVendeur,
    upload.fields([
        { name: "logo", maxCount: 1 },
        { name: "couverture", maxCount: 1 }
    ]),
    async (req, res) => {
        try {
            const vendeurId = req.session.utilisateur.id;

            const { nom, slogan, description } = req.body;

            if (!nom || !nom.trim()) {
                return res.status(400).json({
                    message: "Le nom de la boutique est obligatoire."
                });
            }

            // Numéro WhatsApp : 10 chiffres, ou plus avec l'indicatif. Vide = pas de bouton.
            const telephone = String(req.body.telephone ?? "").trim();
            const chiffres = telephone.replace(/\D/g, "").length;

            if (telephone && (chiffres < 10 || chiffres > 15 || telephone.length > 25)) {
                return res.status(400).json({
                    message: "Le numéro WhatsApp doit contenir au moins 10 chiffres."
                });
            }

            let logoUrl = null;
            let couvertureUrl = null;

            if (req.files?.logo?.[0]) {
                const resultat = await envoyerVersCloudinary(
                    req.files.logo[0].buffer,
                    "nayora/logos-boutiques"
                );

                logoUrl = resultat.secure_url;
            }

            if (req.files?.couverture?.[0]) {
                const resultat = await envoyerVersCloudinary(
                    req.files.couverture[0].buffer,
                    "nayora/couvertures-boutiques"
                );

                couvertureUrl = resultat.secure_url;
            }

            if (req.body.telephone !== undefined) {
                await connexion.promise().query(
                    "UPDATE utilisateurs SET telephone = ? WHERE id = ?",
                    [telephone || null, vendeurId]
                );
            }

            const sql = `
                UPDATE boutiques
                SET
                    nom = ?,
                    slogan = ?,
                    description = ?,
                    logo = COALESCE(?, logo),
                    image_couverture = COALESCE(?, image_couverture)
                WHERE vendeur_id = ?
            `;

            connexion.query(
                sql,
                [
                    nom.trim(),
                    slogan || null,
                    description || null,
                    logoUrl,
                    couvertureUrl,
                    vendeurId
                ],
                (erreur, resultat) => {
                    if (erreur) {
                        console.error("Erreur personnalisation boutique :", erreur);

                        return res.status(500).json({
                            message: "Impossible d'enregistrer les modifications."
                        });
                    }

                    if (resultat.affectedRows === 0) {
                        return res.status(404).json({
                            message: "Aucune boutique trouvée pour ce vendeur."
                        });
                    }

                    return res.json({
                        success: true,
                        message: "Votre boutique a été personnalisée avec succès."
                    });
                }
            );

        } catch (erreur) {
            console.error("Erreur personnalisation :", erreur);

            return res.status(500).json({
                message: "Une erreur est survenue pendant la personnalisation."
            });
        }
    }
);

// PAGES ADMIN
// =================================

app.get("/admin.html", (req, res) => {
    if (!req.session.admin) {
        return res.redirect("/login.html");
    }

    res.sendFile(__dirname + "/public/admin.html");
});

app.get("/admin", verifierAdmin, (req, res) => {
    res.sendFile(__dirname + "/public/admin_nayora.html");
});

app.get("/connexion", (req, res) => {
    if (req.session.admin) {
        return res.redirect("/admin");
    }

    res.sendFile(__dirname + "/public/connexion.html");
});


// =================================
// DONNÉES DU TABLEAU DE BORD NAYORA
// =================================

// Récupérer tous les utilisateurs
app.get("/api/admin/utilisateurs", verifierAdmin, (req, res) => {

    const sql = `
        SELECT id, nom, email, telephone, role, date_creation
        FROM utilisateurs
        ORDER BY date_creation DESC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);
            return res.status(500).json({
                message: "Erreur lors du chargement des utilisateurs."
            });
        }

        res.json(resultats);
    });
});


// Récupérer toutes les boutiques et leurs vendeurs
app.get("/api/admin/boutiques", verifierAdmin, (req, res) => {

    const sql = `
        SELECT
            b.id,
            b.nom,
            b.description,
            b.logo,
            b.slogan,
            b.image_couverture,
            b.statut,
            b.date_creation,
            u.nom AS vendeur_nom,
            u.email AS vendeur_email,
            u.telephone AS vendeur_telephone
        FROM boutiques b
        INNER JOIN utilisateurs u ON u.id = b.vendeur_id
        ORDER BY b.date_creation DESC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);
            return res.status(500).json({
                message: "Erreur lors du chargement des boutiques."
            });
        }

        res.json(resultats);
    });
});


// =================================
// ADMINISTRATEURS
// =================================

// Commissions NAYORA, boutique par boutique (commandes livrées uniquement)
app.get("/api/admin/commissions", verifierAdmin, (req, res) => {

    const sql = `
        SELECT
            b.id,
            b.nom,
            COUNT(DISTINCT cb.commande_id) AS ventes,
            SUM(dc.quantite * dc.prix_unitaire) AS total_ventes
        FROM commandes_boutiques cb
        INNER JOIN boutiques b ON b.id = cb.boutique_id
        INNER JOIN details_commandes dc ON dc.commande_id = cb.commande_id
        INNER JOIN produits p
            ON p.id = dc.produit_id AND p.boutique_id = cb.boutique_id
        WHERE cb.statut = 'Livrée'
        GROUP BY b.id, b.nom
        ORDER BY total_ventes DESC
    `;

    connexion.query(sql, (erreur, resultats) => {
        if (erreur) {
            console.error("Erreur commissions :", erreur.message);
            return res.status(500).json({
                message: "Erreur lors du calcul des commissions."
            });
        }

        res.json({
            taux: TAUX_COMMISSION,
            boutiques: resultats.map(boutique => ({
                ...boutique,
                commission: calculerCommission(boutique.total_ventes)
            }))
        });
    });
});

// Suspendre ou réactiver une boutique
app.put("/api/admin/boutiques/:id/statut", verifierAdmin, (req, res) => {

    const id = Number(req.params.id);
    const { statut } = req.body;

    if (!Number.isInteger(id) || id <= 0 || !["active", "suspendue"].includes(statut)) {
        return res.status(400).json({ message: "Demande invalide." });
    }

    connexion.query(
        "UPDATE boutiques SET statut = ? WHERE id = ?",
        [statut, id],
        (erreur, resultat) => {
            if (erreur) {
                console.error("Erreur statut boutique :", erreur.message);
                return res.status(500).json({ message: "Impossible de modifier la boutique." });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({ message: "Boutique introuvable." });
            }

            res.json({
                message: statut === "active" ? "Boutique réactivée." : "Boutique suspendue."
            });
        }
    );
});

app.get("/api/admin/administrateurs", verifierAdmin, (req, res) => {

    const sql = `
        SELECT id, nom, email, date_creation
        FROM administrateurs
        ORDER BY id DESC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Erreur lors du chargement des administrateurs."
            });
        }

        res.json(resultats);
    });
});

app.post("/api/admin/administrateurs", verifierAdmin, async (req, res) => {

    const { nom, email, motDePasse } = req.body;

    if (!nom || !email || !motDePasse) {
        return res.status(400).json({
            message: "Veuillez remplir tous les champs."
        });
    }

    if (motDePasse.length < 8) {
        return res.status(400).json({
            message: "Le mot de passe doit contenir au moins 8 caractères."
        });
    }

    try {

        const motDePasseHash = await bcrypt.hash(motDePasse, 10);

        const sql = `
            INSERT INTO administrateurs (nom, email, mot_de_passe)
            VALUES (?, ?, ?)
        `;

        connexion.query(
            sql,
            [nom, email, motDePasseHash],
            (erreur, resultat) => {

                if (erreur) {

                    if (erreur.code === "ER_DUP_ENTRY") {
                        return res.status(409).json({
                            message: "Cette adresse email est déjà utilisée."
                        });
                    }

                    console.error(erreur.message);

                    return res.status(500).json({
                        message: "Erreur lors de la création du compte."
                    });
                }

                res.status(201).json({
                    message: "Administrateur ajouté avec succès !"
                });
            }
        );

    } catch (erreur) {

        console.error(erreur.message);

        res.status(500).json({
            message: "Erreur lors de la sécurisation du mot de passe."
        });
    }
});

app.delete("/api/admin/administrateurs/:id", verifierAdmin, (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            message: "Identifiant invalide."
        });
    }

    if (id === Number(req.session.admin.id)) {
        return res.status(403).json({
            message: "Vous ne pouvez pas supprimer votre propre compte."
        });
    }

    const sql = "DELETE FROM administrateurs WHERE id = ?";

    connexion.query(sql, [id], (erreur, resultat) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Erreur lors de la suppression."
            });
        }

        if (resultat.affectedRows === 0) {
            return res.status(404).json({
                message: "Administrateur introuvable."
            });
        }

        res.json({
            message: "Administrateur supprimé avec succès."
        });
    });
});

// =================================
// ROUTE DE TEST
// =================================

app.get("/test", (req, res) => {
    res.send("Mon premier message venant du serveur !");
});

// =================================
// PANIER TEMPORAIRE
// =================================

let panier = [];

app.post("/api/panier", (req, res) => {

    const produit = req.body;

    panier.push(produit);

    res.json({
        message: "Produit ajouté au panier",
        panier: panier
    });
});

// =================================
// PRODUITS
// =================================

// =====================================
// RÉCUPÉRER TOUTES LES BOUTIQUES ACTIVES
// =====================================


// =====================================
// RECHERCHE DE PRODUITS (toutes les boutiques actives)
// Exemple : /api/recherche?q=cadre&tri=prix_asc
// =====================================
app.get("/api/recherche", (req, res) => {

    const terme = String(req.query.q || "").trim().slice(0, 80);

    if (terme.length < 2) {
        return res.status(400).json({
            message: "Saisissez au moins 2 caractères."
        });
    }

    // Seules ces valeurs sont acceptées : le texte du visiteur
    // n'est jamais collé directement dans le SQL.
    const tris = {
        recent: "p.id DESC",
        prix_asc: "prix ASC, p.id DESC",
        prix_desc: "prix DESC, p.id DESC"
    };
    const ordre = Object.hasOwn(tris, req.query.tri) ? tris[req.query.tri] : tris.recent;

    // "%" et "_" ont un sens spécial dans LIKE : on les neutralise.
    const motif = "%" + terme.replace(/[\\%_]/g, "\\$&") + "%";

    // Les cadres personnalisés (30005 et 120005) commencent à 7 500 FCFA (format A4).
    const sql = `
        SELECT
            p.id, p.nom, p.description, p.image, p.stock,
            CASE WHEN p.id IN (30005, 120005) THEN 7500 ELSE p.prix END AS prix,
            p.id IN (30005, 120005) AS prix_variable,
            b.id AS boutique_id,
            b.nom AS boutique_nom
        FROM produits p
        INNER JOIN boutiques b ON b.id = p.boutique_id
        WHERE b.statut = 'active'
          AND (p.nom LIKE ? OR p.description LIKE ?)
        ORDER BY ${ordre}
        LIMIT 48
    `;

    connexion.query(sql, [motif, motif], (erreur, resultats) => {
        if (erreur) {
            console.error("Erreur recherche :", erreur.message);
            return res.status(500).json({
                message: "La recherche est momentanément indisponible."
            });
        }

        res.json(resultats);
    });
});

// Numéro Wave affiché aux clients sur la page de commande (réglé dans Render).
app.get("/api/paiement-wave", (req, res) => {
    res.json({ numero: process.env.WAVE_NUMERO || null });
});

app.get("/api/produits", (req, res) => {

    const boutiqueId = req.query.boutique_id;

    // Les produits d'une boutique suspendue ne sont plus affichés
    let sql = `SELECT * FROM produits WHERE (boutique_id IS NULL
        OR boutique_id IN (SELECT id FROM boutiques WHERE statut = 'active'))`;
    let valeurs = [];

    // Si une boutique précise est demandée
    if (boutiqueId !== undefined) {

        const id = Number(boutiqueId);

        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                message: "Identifiant de boutique invalide."
            });
        }

        sql += " AND boutique_id = ?";
        valeurs.push(id);
    }

    connexion.query(sql, valeurs, (erreur, resultats) => {

        if (erreur) {
            console.error("Erreur MySQL :", erreur.message);

            return res.status(500).json({
                message: "Impossible de récupérer les produits."
            });
        }

        res.json(resultats);
    });
});



// =====================================
// RÉCUPÉRER TOUTES LES BOUTIQUES ACTIVES
// =====================================

app.get("/api/boutiques", (req, res) => {

    const sql = `
        SELECT
            b.id,
            b.nom,
                        b.description,
            b.logo,
            b.slogan,
            b.image_couverture,
            b.statut
        FROM boutiques b
        WHERE b.statut = 'active'
        ORDER BY b.id ASC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error("Erreur récupération boutiques :", erreur);

            return res.status(500).json({
                message: "Impossible de récupérer les boutiques."
            });
        }

        res.json(resultats);
    });
});

/* =========================================
   RECUPERER LES INFORMATIONS D'UNE BOUTIQUE
========================================= */

app.get("/api/boutiques/:id", (req, res) => {

    const boutiqueId = Number(req.params.id);

    if (!Number.isInteger(boutiqueId) || boutiqueId <= 0) {
        return res.status(400).json({
            message: "Identifiant de boutique invalide."
        });
    }


const sql = `
    SELECT
        b.id,
        b.nom,
        b.description,
        b.logo,
        b.slogan,
        b.image_couverture,
        b.statut,
        u.telephone
    FROM boutiques b
    INNER JOIN utilisateurs u
        ON b.vendeur_id = u.id
    WHERE b.id = ?
    AND b.statut = 'active'
`;

    connexion.query(sql, [boutiqueId], (erreur, resultats) => {

        if (erreur) {
    console.error("ERREUR SQL BOUTIQUE :", erreur);
    console.error("CODE :", erreur.code);
    console.error("MESSAGE :", erreur.message);

    return res.status(500).json({
        message: "Impossible de récupérer cette boutique.",
        erreur: erreur.message,
        code: erreur.code
    });
}
        if (resultats.length === 0) {
            return res.status(404).json({
                message: "Boutique introuvable ou inactive."
            });
        }

        res.json(resultats[0]);
    });
});


app.post("/api/produits", verifierAdmin, (req, res) => {

    const { nom, description, prix, image, stock } = req.body;

    if (
        !nom ||
        !description ||
        prix === undefined ||
        prix === "" ||
        !image ||
        stock === undefined ||
        stock === ""
    ) {
        return res.status(400).json({
            message: "Veuillez remplir tous les champs."
        });
    }

    if (
        !Number.isFinite(Number(prix)) ||
        Number(prix) <= 0 ||
        !Number.isInteger(Number(stock)) ||
        Number(stock) < 0
    ) {
        return res.status(400).json({
            message: "Prix ou stock invalide."
        });
    }

    const sql = `
        INSERT INTO produits
        (nom, description, prix, image, stock)
        VALUES (?, ?, ?, ?, ?)
    `;

    connexion.query(
        sql,
        [nom, description, Number(prix), image, Number(stock)],
        (erreur, resultat) => {

            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de l'ajout du produit."
                });
            }

            res.status(201).json({
                message: "Produit ajouté avec succès !",
                id: resultat.insertId
            });
        }
    );
});

app.put("/api/produits/:id", verifierAdmin, (req, res) => {

    const id = Number(req.params.id);

    const { nom, description, prix, image, stock } = req.body;

    if (
        !Number.isInteger(id) || id <= 0 ||
        !nom?.trim() ||
        !description?.trim() ||
        !image?.trim() ||
        prix === undefined || prix === "" ||
        stock === undefined || stock === ""
    ) {
        return res.status(400).json({
            message: "Informations invalides."
        });
    }

    if (
        !Number.isFinite(Number(prix)) ||
        Number(prix) <= 0 ||
        !Number.isInteger(Number(stock)) ||
        Number(stock) < 0
    ) {
        return res.status(400).json({
            message: "Prix ou stock invalide."
        });
    }

    const sql = `
        UPDATE produits
        SET nom = ?, description = ?, prix = ?, image = ?, stock = ?
        WHERE id = ?
    `;

    connexion.query(
        sql,
        [
            nom.trim(),
            description.trim(),
            Number(prix),
            image.trim(),
            Number(stock),
            id
        ],
        (erreur, resultat) => {

            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de la modification."
                });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({
                    message: "Produit introuvable."
                });
            }

            res.json({
                message: "Produit modifié avec succès !"
            });
        }
    );
});

app.delete("/api/produits/:id", verifierAdmin, (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            message: "Identifiant invalide."
        });
    }

    const sql = "DELETE FROM produits WHERE id = ?";

    connexion.query(sql, [id], (erreur, resultat) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Erreur lors de la suppression."
            });
        }

        if (resultat.affectedRows === 0) {
            return res.status(404).json({
                message: "Produit introuvable."
            });
        }

        res.json({
            message: "Produit supprimé avec succès !"
        });
    });
});

// =================================
// ENREGISTRER UNE COMMANDE
// =================================


/* =================================
   GESTION DES PRODUITS VENDEUR
================================= */

// AFFICHER LES PRODUITS DE SA BOUTIQUE

app.get("/api/vendeur/produits", verifierVendeur, (req, res) => {

    const sql = `
        SELECT p.*
        FROM produits p
        INNER JOIN boutiques b ON p.boutique_id = b.id
        WHERE b.vendeur_id = ?
        ORDER BY p.id DESC
    `;

    connexion.query(sql, [req.session.utilisateur.id], (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Impossible de récupérer vos produits."
            });
        }

        res.json(resultats);
    });
});


// AJOUTER UN PRODUIT À SA BOUTIQUE

app.post("/api/vendeur/produits", verifierVendeur, (req, res) => {

    const { nom, description, prix, image, stock } = req.body;

    if (
        !nom?.trim() ||
        !description?.trim() ||
        !image?.trim() ||
        prix === undefined || prix === "" ||
        stock === undefined || stock === ""
    ) {
        return res.status(400).json({
            message: "Veuillez remplir tous les champs."
        });
    }

    if (
        !Number.isFinite(Number(prix)) ||
        Number(prix) <= 0 ||
        !Number.isInteger(Number(stock)) ||
        Number(stock) < 0
    ) {
        return res.status(400).json({
            message: "Prix ou stock invalide."
        });
    }

    const sql = `
        INSERT INTO produits
        (nom, description, prix, image, stock, boutique_id)

        SELECT ?, ?, ?, ?, ?, id
        FROM boutiques
        WHERE vendeur_id = ? AND statut = 'active'
    `;

    connexion.query(
        sql,
        [
            nom.trim(),
            description.trim(),
            Number(prix),
            image.trim(),
            Number(stock),
            req.session.utilisateur.id
        ],
        (erreur, resultat) => {

            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de l'ajout du produit."
                });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({
                    message: "Aucune boutique active trouvée."
                });
            }

            res.status(201).json({
                message: "Produit ajouté à votre boutique !",
                id: resultat.insertId
            });
        }
    );
});


// MODIFIER UN PRODUIT DE SA BOUTIQUE

app.put("/api/vendeur/produits/:id", verifierVendeur, (req, res) => {

    const id = Number(req.params.id);
    const { nom, description, prix, image, stock } = req.body;

    if (
        !Number.isInteger(id) || id <= 0 ||
        !nom?.trim() ||
        !description?.trim() ||
        !image?.trim() ||
        prix === undefined || prix === "" ||
        stock === undefined || stock === ""
    ) {
        return res.status(400).json({
            message: "Informations invalides."
        });
    }

    if (
        !Number.isFinite(Number(prix)) ||
        Number(prix) <= 0 ||
        !Number.isInteger(Number(stock)) ||
        Number(stock) < 0
    ) {
        return res.status(400).json({
            message: "Prix ou stock invalide."
        });
    }

    const sql = `
        UPDATE produits p
        INNER JOIN boutiques b ON p.boutique_id = b.id
        SET
            p.nom = ?,
            p.description = ?,
            p.prix = ?,
            p.image = ?,
            p.stock = ?
        WHERE p.id = ? AND b.vendeur_id = ?
    `;

    connexion.query(
        sql,
        [
            nom.trim(),
            description.trim(),
            Number(prix),
            image.trim(),
            Number(stock),
            id,
            req.session.utilisateur.id
        ],
        (erreur, resultat) => {

            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de la modification."
                });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({
                    message: "Produit introuvable dans votre boutique."
                });
            }

            res.json({
                message: "Produit modifié avec succès !"
            });
        }
    );
});


// SUPPRIMER UN PRODUIT DE SA BOUTIQUE

app.delete("/api/vendeur/produits/:id", verifierVendeur, (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            message: "Identifiant invalide."
        });
    }

    const sql = `
        DELETE p
        FROM produits p
        INNER JOIN boutiques b ON p.boutique_id = b.id
        WHERE p.id = ? AND b.vendeur_id = ?
    `;

    connexion.query(
        sql,
        [id, req.session.utilisateur.id],
        (erreur, resultat) => {

            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de la suppression."
                });
            }

            if (resultat.affectedRows === 0) {
                return res.status(404).json({
                    message: "Produit introuvable dans votre boutique."
                });
            }

            res.json({
                message: "Produit supprimé avec succès !"
            });
        }
    );
});


app.post("/api/commandes", (req, res) => {

   const {
    nom,
    telephone,
    modeReception,
    adresse,
    modePaiement,
    produits,
    photoPersonnaliseeUrl,
    tailleCadre,
    reference_paiement: referencePaiement
} = req.body;
    if (
        !nom?.trim() ||
        !telephone?.trim() ||
        !["Livraison à domicile", "Retrait sur place"].includes(modeReception) ||
        !modePaiement ||
        !Array.isArray(produits) ||
        produits.length === 0
    ) {
        return res.status(400).json({
            message: "Informations de commande invalides."
        });
    }

    if (modePaiement === "Wave" && !referencePaiement?.trim()) {
    return res.status(400).json({
        message: "Veuillez renseigner la référence de votre paiement Wave."
    });
}

    if (
        modeReception === "Livraison à domicile" &&
        !adresse?.trim()
    ) {
        return res.status(400).json({
            message: "Veuillez renseigner votre adresse."
        });
    }

    const quantites = new Map();

    for (const produit of produits) {

        const id = Number(produit.id);
        const quantite = Number(produit.quantite);

        if (
            !Number.isInteger(id) || id <= 0 ||
            !Number.isInteger(quantite) || quantite <= 0
        ) {
            return res.status(400).json({
                message: "Un produit ou une quantité est invalide."
            });
        }

        quantites.set(
            id,
            (quantites.get(id) || 0) + quantite
        );
    }

    const ids = [...quantites.keys()];

    // Obtenir une véritable connexion pour la transaction
    connexion.getConnection((erreurConnexion, connection) => {

        if (erreurConnexion) {
            console.error("Connexion MySQL :", erreurConnexion.message);

            return res.status(500).json({
                message: "Impossible de se connecter à la base de données."
            });
        }

        const executer = (sql, valeurs = []) => {
            return new Promise((resolve, reject) => {

                connection.query(sql, valeurs, (erreur, resultat) => {

                    if (erreur) {
                        return reject(erreur);
                    }

                    resolve(resultat);
                });
            });
        };

        connection.beginTransaction(async (erreurTransaction) => {

            if (erreurTransaction) {
                console.error(erreurTransaction.message);
                connection.release();

                return res.status(500).json({
                    message: "Impossible de démarrer la commande."
                });
            }

            try {

                // Verrouiller les produits pendant la commande
                const placeholders = ids.map(() => "?").join(",");

                const sqlProduits = `
                   SELECT id, nom, prix, stock, boutique_id
FROM produits
WHERE id IN (${placeholders})
FOR UPDATE
                `;

                const produitsBDD = await executer(sqlProduits, ids);

                if (produitsBDD.length !== ids.length) {
                    throw new Error("Un produit de votre panier n'existe plus.");
                }

                const boutiquesSuspendues = await executer(
                    `SELECT p.id FROM produits p
                     INNER JOIN boutiques b ON b.id = p.boutique_id
                     WHERE p.id IN (${placeholders}) AND b.statut <> 'active'`,
                    ids
                );

                if (boutiquesSuspendues.length > 0) {
                    throw new Error("Cette boutique n'est plus disponible.");
                }

              let sousTotal = 0;
const prixParProduit = new Map();

for (const produit of produitsBDD) {

    const quantite = quantites.get(produit.id);

    if (produit.stock < quantite) {
        throw new Error(
            `Stock insuffisant pour : ${produit.nom}`
        );
    }

    let prixUnitaire = Number(produit.prix);


    // Tarifs des cadres personnalisés
const cadresPersonnalises = {
    30005: 1,     // Atelier des Souvenirs
    120005: 30001 // Graduation Souvenirs
};

if (
    cadresPersonnalises[Number(produit.id)] &&
    photoPersonnaliseeUrl &&
    tailleCadre
) {
    const boutiqueAttendue = cadresPersonnalises[Number(produit.id)];

    if (Number(produit.boutique_id) !== boutiqueAttendue) {
        throw new Error("Boutique invalide pour cette personnalisation.");
    }

    const tarifs = {
        A4: 7500,
        A3: 10000,
        A2: 18000
    };

    if (!tarifs[tailleCadre]) {
        throw new Error("Format de cadre invalide.");
    }

    prixUnitaire = tarifs[tailleCadre];
}
    prixParProduit.set(produit.id, prixUnitaire);

    sousTotal += prixUnitaire * quantite;
}

                const fraisLivraison =
                    modeReception === "Livraison à domicile" ? 1000 : 0;

                const total = sousTotal + fraisLivraison;

                const adresseFinale =
                    modeReception === "Livraison à domicile"
                        ? adresse.trim()
                        : "";

                // Enregistrer la commande
              const sqlCommande = `
    INSERT INTO commandes
    (
        nom_client,
        telephone,
        adresse,
        total,
        mode_reception,
        mode_paiement,
        photo_personnalisee_url,
        taille_cadre,
        reference_paiement,
        statut_paiement
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`;

               const resultatCommande = await executer(sqlCommande, [
    
    nom.trim(),
    telephone.trim(),
    adresseFinale,
    total,
    modeReception,
    modePaiement,
    photoPersonnaliseeUrl || null,
    tailleCadre || null,
    modePaiement === "Wave" ? referencePaiement.trim() : null,
    modePaiement === "Wave" ? "À vérifier" : "Non requis"
]);


                const commandeId = resultatCommande.insertId;

                // Enregistrer les détails et diminuer le stock
                for (const produit of produitsBDD) {

                    const quantite = quantites.get(produit.id);

                    await executer(
                        `INSERT INTO details_commandes
                        (commande_id, produit_id, quantite, prix_unitaire)
                        VALUES (?, ?, ?, ?)`,
                        [
                            commandeId,
                            produit.id,
                            quantite,
                            prixParProduit.get(produit.id)
                        ]
                    );

                    await executer(
                        `UPDATE produits
                        SET stock = stock - ?
                        WHERE id = ?`,
                        [quantite, produit.id]
                    );
                }

                // Créer une association pour chaque boutique concernée
const boutiquesConcernees = [
    ...new Set(
        produitsBDD
            .map(produit => Number(produit.boutique_id))
            .filter(id => Number.isInteger(id) && id > 0)
    )
];

for (const boutiqueId of boutiquesConcernees) {
    await executer(
        `INSERT INTO commandes_boutiques
            (commande_id, boutique_id, statut)
         VALUES (?, ?, 'En attente')`,
        [commandeId, boutiqueId]
    );
}
                // Valider la transaction
                connection.commit((erreurCommit) => {

                    if (erreurCommit) {

                        return connection.rollback(() => {

                            connection.release();

                            console.error(erreurCommit.message);

                            res.status(500).json({
                                message: "Impossible de valider la commande."
                            });
                        });
                    }

                    connection.release();

                    res.status(201).json({
                        message: "Commande enregistrée avec succès !",
                        commandeId: commandeId,
                        total: total
                    });
                });

            } catch (erreur) {

                connection.rollback(() => {

                    connection.release();

                    console.error("Erreur commande :", erreur.message);

                    const erreurStock =
                        erreur.message.startsWith("Stock insuffisant") ||
                        erreur.message.includes("n'existe plus") ||
                        erreur.message.includes("n'est plus disponible");

                    res.status(erreurStock ? 409 : 500).json({
                        message: erreur.message
                    });
                });
            }
        });
    });
});

// =================================
// AFFICHER TOUTES LES COMMANDES
// =================================


app.get("/api/commandes", verifierAdmin, (req, res) => {

    const sql = `
        SELECT
            c.*,
            dc.quantite,
            dc.prix_unitaire,
            p.nom AS produit_nom,
            p.boutique_id,
            b.nom AS boutique_nom
        FROM commandes c
        LEFT JOIN details_commandes dc
            ON c.id = dc.commande_id
        LEFT JOIN produits p
            ON dc.produit_id = p.id
        LEFT JOIN boutiques b
            ON p.boutique_id = b.id
        ORDER BY c.date_commande DESC, c.id DESC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Impossible de récupérer les commandes."
            });
        }

        const commandes = {};

        resultats.forEach(ligne => {

            if (!commandes[ligne.id]) {
                commandes[ligne.id] = {
                    id: ligne.id,
                    nom_client: ligne.nom_client,
                    telephone: ligne.telephone,
                    adresse: ligne.adresse,
                    total: ligne.total,
                    statut: ligne.statut,
                    date_commande: ligne.date_commande,
                    mode_reception: ligne.mode_reception,
mode_paiement: ligne.mode_paiement,
reference_paiement: ligne.reference_paiement,
statut_paiement: ligne.statut_paiement,
date_paiement: ligne.date_paiement,
date_verification: ligne.date_verification,
photo_personnalisee_url: ligne.photo_personnalisee_url,
                    taille_cadre: ligne.taille_cadre,
                    produits: []
                };
            }

            if (ligne.produit_nom) {
                commandes[ligne.id].produits.push({
                    nom: ligne.produit_nom,
                    quantite: ligne.quantite,
                    prix: ligne.prix_unitaire,
                    boutique_id: ligne.boutique_id,
                    boutique_nom: ligne.boutique_nom
                });
            }
        });

        res.json(Object.values(commandes));
    });
});

// =================================
// COMMANDES AVEC PAGINATION ET FILTRES
// =================================

app.get("/api/commandes/paginees", verifierAdmin, (req, res) => {

    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limite = 10;
    const debut = (page - 1) * limite;

    const statut = req.query.statut || "";
    const recherche = req.query.recherche || "";

    let conditions = [];
    let valeurs = [];

    if (statut) {
        conditions.push("statut = ?");
        valeurs.push(statut);
    }

    if (recherche) {

        conditions.push(
            "(CAST(id AS CHAR) LIKE ? OR nom_client LIKE ? OR telephone LIKE ?)"
        );

        const terme = `%${recherche}%`;

        valeurs.push(terme, terme, terme);
    }

    const where = conditions.length
        ? "WHERE " + conditions.join(" AND ")
        : "";

    const sqlTotal = `
        SELECT COUNT(*) AS total
        FROM commandes
        ${where}
    `;

    connexion.query(sqlTotal, valeurs, (erreur, resultatTotal) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Erreur lors du comptage des commandes."
            });
        }

        const total = resultatTotal[0].total;
        const totalPages = Math.ceil(total / limite);

        const sqlCommandes = `
            SELECT
                c.*,
                dc.quantite,
                dc.prix_unitaire,
                p.nom AS produit_nom
            FROM (
                SELECT *
                FROM commandes
                ${where}
                ORDER BY date_commande DESC, id DESC
                LIMIT ? OFFSET ?
            ) c
            LEFT JOIN details_commandes dc
                ON c.id = dc.commande_id
            LEFT JOIN produits p
                ON dc.produit_id = p.id
            ORDER BY c.date_commande DESC, c.id DESC
        `;

        connexion.query(
            sqlCommandes,
            [...valeurs, limite, debut],
            (erreur, resultats) => {

                if (erreur) {
                    console.error(erreur.message);

                    return res.status(500).json({
                        message: "Erreur lors du chargement des commandes."
                    });
                }

                const commandes = {};

                resultats.forEach(ligne => {

                    if (!commandes[ligne.id]) {
                        commandes[ligne.id] = {
                            id: ligne.id,
                            nom_client: ligne.nom_client,
                            telephone: ligne.telephone,
                            adresse: ligne.adresse,
                            total: ligne.total,
                            statut: ligne.statut,
                            date_commande: ligne.date_commande,
                            mode_reception: ligne.mode_reception,
                            mode_paiement: ligne.mode_paiement,

photo_personnalisee_url: ligne.photo_personnalisee_url,
taille_cadre: ligne.taille_cadre,
produits: []
                        };
                    }

                    if (ligne.produit_nom) {
                        commandes[ligne.id].produits.push({
                            nom: ligne.produit_nom,
                            quantite: ligne.quantite,
                            prix: ligne.prix_unitaire
                        });
                    }
                });

                res.json({
                    commandes: Object.values(commandes),
                    total: total,
                    page: page,
                    totalPages: totalPages
                });
            }
        );
    });
});

// =================================
// MODIFIER LE STATUT D'UNE COMMANDE
// =================================
app.put("/api/commandes/:id/paiement", verifierAdmin, async (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            message: "Identifiant de commande invalide."
        });
    }

    try {
        const [resultat] = await connexion.promise().query(
            `UPDATE commandes
             SET statut_paiement = 'Payé',
                 date_verification = NOW()
             WHERE id = ?
             AND mode_paiement = 'Wave'
             AND statut_paiement = 'À vérifier'`,
            [id]
        );

        if (resultat.affectedRows === 0) {
            return res.status(400).json({
                message: "Commande introuvable ou paiement déjà traité."
            });
        }

        res.json({
            message: "Paiement Wave confirmé avec succès."
        });

    } catch (erreur) {
        console.error("Erreur confirmation Wave :", erreur);

        res.status(500).json({
            message: "Impossible de confirmer le paiement."
        });
    }
});

app.put("/api/commandes/:id/statut", verifierAdmin, async (req, res) => {

    const id = Number(req.params.id);

    const { statut } = req.body;

    const statutsAutorises = [
        "En attente",
        "En préparation",
        "Prête",
        "Livrée",
        "Annulée"
    ];

    if (
        !Number.isInteger(id) ||
        id <= 0 ||
        !statutsAutorises.includes(statut)
    ) {
        return res.status(400).json({
            message: "Identifiant ou statut invalide."
        });
    }

    const db = connexion.promise();
    let connection;

    try {
        connection = await db.getConnection();

        await connection.beginTransaction();

        const [commande] = await connection.query(
            "SELECT id FROM commandes WHERE id = ? FOR UPDATE",
            [id]
        );

        if (commande.length === 0) {
            await connection.rollback();

            return res.status(404).json({
                message: "Commande introuvable."
            });
        }

        const [boutiques] = await connection.query(
            `SELECT id, statut
             FROM commandes_boutiques
             WHERE commande_id = ?
             FOR UPDATE`,
            [id]
        );

        for (const boutique of boutiques) {

            if (boutique.statut !== statut) {
                await connection.query(
                    `INSERT INTO historique_commandes_boutiques
                    (commande_boutique_id, ancien_statut, nouveau_statut)
                    VALUES (?, ?, ?)`,
                    [boutique.id, boutique.statut, statut]
                );
            }
        }

        await connection.query(
            `UPDATE commandes_boutiques
             SET statut = ?, date_modification = CURRENT_TIMESTAMP
             WHERE commande_id = ?`,
            [statut, id]
        );

        await connection.query(
            "UPDATE commandes SET statut = ? WHERE id = ?",
            [statut, id]
        );

        await connection.commit();

        const [commandes] = await db.query(
            "SELECT id, nom_client, telephone FROM commandes WHERE id = ?",
            [id]
        );

        return res.json({
            message: "Statut de la commande modifié !",
            commande: commandes[0]
        });

    } catch (erreur) {

        if (connection) {
            await connection.rollback();
        }

        console.error("Erreur modification statut :", erreur);

        return res.status(500).json({
            message: "Erreur lors de la modification du statut."
        });

    } finally {

        if (connection) {
            connection.release();
        }
    }
});

// =================================
// STATISTIQUES DU TABLEAU DE BORD
// =================================

app.get("/api/statistiques", verifierAdmin, (req, res) => {

    const sql = `
        SELECT
            COUNT(*) AS nombre_commandes,

            COALESCE(
                SUM(CASE
                    WHEN statut = 'Livrée' THEN total
                    ELSE 0
                END), 0
            ) AS chiffre_affaires,

            COALESCE(
                SUM(CASE
                    WHEN statut = 'En attente' THEN 1
                    ELSE 0
                END), 0
            ) AS commandes_attente,

            COALESCE(
                SUM(CASE
                    WHEN statut = 'Livrée' THEN 1
                    ELSE 0
                END), 0
            ) AS commandes_livrees

        FROM commandes
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error("Erreur statistiques :", erreur.message);

            return res.status(500).json({
                message: "Erreur lors du chargement des statistiques."
            });
        }

        res.json(resultats[0]);
    });
});

// =================================
// EVOLUTION DES VENTES SUR 7 JOURS
// =================================

app.get("/api/statistiques/ventes", verifierAdmin, (req, res) => {

    const sql = `
        SELECT
            DATE(date_commande) AS date,

            COALESCE(
                SUM(CASE
                    WHEN statut = 'Livrée' THEN total
                    ELSE 0
                END), 0
            ) AS chiffre_affaires

        FROM commandes

        WHERE date_commande >= CURDATE() - INTERVAL 6 DAY

        GROUP BY DATE(date_commande)

        ORDER BY date ASC
    `;

    connexion.query(sql, (erreur, resultats) => {

        if (erreur) {
            console.error("Erreur graphique :", erreur.message);

            return res.status(500).json({
                message: "Erreur lors du chargement des ventes."
            });
        }

        res.json(resultats);
    });
});

// =================================
// CONNEXION ADMINISTRATEUR
// =================================

app.post("/api/admin/connexion", (req, res) => {

    const { email, motDePasse } = req.body;


    if (!email || !motDePasse) {
        return res.status(400).json({
            message: "Veuillez remplir tous les champs."
        });
    }

    const sql = "SELECT * FROM administrateurs WHERE email = ?";

    connexion.query(sql, [email], async (erreur, resultats) => {

        if (erreur) {
            console.error(erreur.message);

            return res.status(500).json({
                message: "Erreur du serveur."
            });
        }

        if (resultats.length === 0) {
            return res.status(401).json({
                message: "Email ou mot de passe incorrect."
            });
        }

        const administrateur = resultats[0];

        const motDePasseCorrect = await bcrypt.compare(
            motDePasse,
            administrateur.mot_de_passe
        );

        if (!motDePasseCorrect) {
            return res.status(401).json({
                message: "Email ou mot de passe incorrect."
            });
        }

        req.session.regenerate((erreurRegeneration) => {

            if (erreurRegeneration) {
                console.error(erreurRegeneration.message);

                return res.status(500).json({
                    message: "Impossible de sécuriser la session."
                });
            }

            req.session.admin = {
                id: administrateur.id,
                nom: administrateur.nom,
                email: administrateur.email
            };

            req.session.save((erreurSession) => {

                if (erreurSession) {
                    console.error(erreurSession.message);

                    return res.status(500).json({
                        message: "Impossible de créer la session."
                    });
                }

                res.json({
                    message: "Connexion réussie !"
                });
            });
        });
    });
});

// =================================
// DECONNEXION ADMINISTRATEUR
// =================================

app.post("/api/admin/deconnexion", (req, res) => {

    req.session.destroy((erreur) => {

        if (erreur) {
            return res.status(500).json({
                message: "Erreur lors de la déconnexion."
            });
        }

        res.json({
            message: "Déconnexion réussie !"
        });
    });
});

// =================================
// TEST SUIVI DE COMMANDE
// =================================

app.get("/api/test-suivi", (req, res) => {

    console.log("TEST SUIVI ATTEINT");

    res.send("ROUTE TEST OK");
});

// =================================
// SUIVI DE COMMANDE
// =================================

// "+225 07 01 02 03 04" et "0701020304" désignent le même numéro.
const normaliserTelephone = telephone =>
    String(telephone ?? "").replace(/\D/g, "").replace(/^(00)?225(?=\d{10}$)/, "");

// Les numéros de commande se suivent : on pourrait les deviner un par un.
// Chaque téléphone a donc droit à 5 essais ratés par quart d'heure.
const ESSAIS_MAX = 5;
const essaisSuivi = new Map();
setInterval(() => essaisSuivi.clear(), 15 * 60 * 1000);

app.post("/api/suivi-commande", (req, res) => {

    const numeroCommande = Number(req.body.numeroCommande);
    const telephone = normaliserTelephone(req.body.telephone);

    if (!Number.isInteger(numeroCommande) || numeroCommande <= 0 || !telephone) {
        return res.status(400).json({
            message: "Veuillez saisir votre numéro de commande et votre téléphone."
        });
    }

    // L'essai est compté avant la recherche, puis effacé si elle réussit.
    const essais = (essaisSuivi.get(telephone) || 0) + 1;

    if (essais > ESSAIS_MAX) {
        return res.status(429).json({
            message: "Trop d'essais avec ce numéro de téléphone. Réessayez dans 15 minutes."
        });
    }

    essaisSuivi.set(telephone, essais);

    const sql = `
    SELECT
        c.id,
        c.nom_client,
        c.telephone,
        c.statut,
        c.total,
        c.date_commande,
        c.mode_reception,
        c.mode_paiement,
        CASE
            WHEN EXISTS (
                SELECT 1
                FROM commandes_boutiques cb
                WHERE cb.commande_id = c.id
                AND cb.boutique_id = 1
            ) THEN 1
            ELSE 0
        END AS atelier_souvenirs
    FROM commandes c
    WHERE c.id = ?
`;

    connexion.query(
        sql,
        [numeroCommande],
        (erreur, resultats) => {

            if (erreur) {
                essaisSuivi.delete(telephone); // une panne n'est pas la faute du client
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur lors de la recherche de votre commande."
                });
            }

            const commande = resultats[0];

            // Même message dans les deux cas, pour ne pas révéler qu'une commande existe
            if (!commande || normaliserTelephone(commande.telephone) !== telephone) {
                return res.status(404).json({
                    message: "Aucune commande trouvée. Vérifiez votre numéro de commande et votre téléphone."
                });
            }

            essaisSuivi.delete(telephone);

res.json({
    ...commande,
    numero_wave:
        commande.mode_paiement === "Wave" &&
        Number(commande.atelier_souvenirs) === 1
            ? process.env.WAVE_NUMERO
            : null
});
        }
    );
});



// =================================
// DEMARRER LE SERVEUR
// =================================


/* =================================
   INSCRIPTION CLIENT ET VENDEUR
================================= */

app.post("/api/inscription", async (req, res) => {
    const {
        nom,
        email,
        telephone,
        motDePasse,
        role,
        nomBoutique,
        descriptionBoutique
    } = req.body;

    if (
        !nom?.trim() ||
        !email?.trim() ||
        !motDePasse ||
        !["client", "vendeur"].includes(role)
    ) {
        return res.status(400).json({
            message: "Informations d'inscription invalides."
        });
    }

    if (motDePasse.length < 8) {
        return res.status(400).json({
            message: "Le mot de passe doit contenir au moins 8 caractères."
        });
    }

    if (role === "vendeur" && !nomBoutique?.trim()) {
        return res.status(400).json({
            message: "Le nom de votre boutique est obligatoire."
        });
    }

    let connection;

    try {
        const motDePasseHash = await bcrypt.hash(motDePasse, 10);

        connection = await connexion.promise().getConnection();
        await connection.beginTransaction();

        const [resultat] = await connection.execute(
            `INSERT INTO utilisateurs
            (nom, email, telephone, mot_de_passe, role)
            VALUES (?, ?, ?, ?, ?)`,
            [
                nom.trim(),
                email.trim().toLowerCase(),
                telephone?.trim() || null,
                motDePasseHash,
                role
            ]
        );

        const utilisateurId = resultat.insertId;

        if (role === "vendeur") {
            await connection.execute(
                `INSERT INTO boutiques
                (vendeur_id, nom, description, statut)
                VALUES (?, ?, ?, 'active')`,
                [
                    utilisateurId,
                    nomBoutique.trim(),
                    descriptionBoutique?.trim() || null
                ]
            );
        }

        await connection.commit();

        req.session.regenerate((erreur) => {
            if (erreur) {
                console.error(erreur.message);

                return res.status(201).json({
                    message: "Compte créé. Connectez-vous pour continuer."
                });
            }

            req.session.utilisateur = {
                id: utilisateurId,
                nom: nom.trim(),
                email: email.trim().toLowerCase(),
                role
            };

            req.session.save((erreurSession) => {
                if (erreurSession) {
                    console.error(erreurSession.message);

                    return res.status(201).json({
                        message: "Compte créé. Connectez-vous pour continuer."
                    });
                }

                res.status(201).json({
                    message: role === "vendeur"
                        ? "Votre compte et votre boutique ont été créés !"
                        : "Votre compte client a été créé !",
                    utilisateur: req.session.utilisateur
                });
            });
        });

    } catch (erreur) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Erreur inscription :", erreur.message);

        if (erreur.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Cette adresse email est déjà utilisée."
            });
        }

        res.status(500).json({
            message: "Erreur lors de la création du compte."
        });

    } finally {
        if (connection) connection.release();
    }
});


/* =================================
   DEVENIR VENDEUR
================================= */

app.post("/api/devenir-vendeur", verifierUtilisateur, async (req, res) => {
    const { nomBoutique, descriptionBoutique } = req.body;

    if (!nomBoutique?.trim()) {
        return res.status(400).json({
            message: "Le nom de votre boutique est obligatoire."
        });
    }

    const utilisateurId = req.session.utilisateur.id;

    // Un vendeur ne doit pas créer une deuxième boutique.
    if (req.session.utilisateur.role === "vendeur") {
        return res.status(409).json({
            message: "Vous possédez déjà un compte vendeur."
        });
    }

    let connection;

    try {
        connection = await connexion.promise().getConnection();
        await connection.beginTransaction();

        // Vérifier le rôle réel dans la base de données.
        const [utilisateurs] = await connection.execute(
            "SELECT id, role FROM utilisateurs WHERE id = ? FOR UPDATE",
            [utilisateurId]
        );

        if (utilisateurs.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Utilisateur introuvable."
            });
        }

        if (utilisateurs[0].role === "vendeur") {
            await connection.rollback();
            return res.status(409).json({
                message: "Vous êtes déjà vendeur."
            });
        }

        // Créer la boutique.
        await connection.execute(
            `INSERT INTO boutiques
            (vendeur_id, nom, description, statut)
            VALUES (?, ?, ?, 'active')`,
            [
                utilisateurId,
                nomBoutique.trim(),
                descriptionBoutique?.trim() || null
            ]
        );

        // Transformer le compte client en vendeur.
        await connection.execute(
            "UPDATE utilisateurs SET role = 'vendeur' WHERE id = ?",
            [utilisateurId]
        );

        await connection.commit();

        // Actualiser le rôle dans la session.
        req.session.utilisateur.role = "vendeur";

        req.session.save((erreurSession) => {
            if (erreurSession) {
                console.error("Erreur session vendeur :", erreurSession.message);

                return res.status(500).json({
                    message: "Boutique créée. Veuillez vous reconnecter."
                });
            }

            return res.status(201).json({
                message: "Félicitations ! Votre boutique a été créée.",
                utilisateur: req.session.utilisateur
            });
        });

    } catch (erreur) {
        if (connection) {
            await connection.rollback();
        }

        console.error("Erreur devenir vendeur :", erreur.message);

        if (erreur.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "Une boutique existe déjà pour ce compte."
            });
        }

        return res.status(500).json({
            message: "Erreur lors de la création de votre boutique."
        });

    } finally {
        if (connection) connection.release();
    }
});


/* =================================
   CONNEXION CLIENT ET VENDEUR
================================= */

app.post("/api/connexion", (req, res) => {
    const { email, motDePasse } = req.body;

    if (!email || !motDePasse) {
        return res.status(400).json({
            message: "Veuillez remplir tous les champs."
        });
    }

    connexion.query(
        "SELECT * FROM utilisateurs WHERE email = ?",
        [email.trim().toLowerCase()],
        async (erreur, resultats) => {
            if (erreur) {
                console.error(erreur.message);

                return res.status(500).json({
                    message: "Erreur du serveur."
                });
            }

            if (resultats.length === 0) {
                return res.status(401).json({
                    message: "Email ou mot de passe incorrect."
                });
            }

            const utilisateur = resultats[0];

            const motDePasseCorrect = await bcrypt.compare(
                motDePasse,
                utilisateur.mot_de_passe
            );

            if (!motDePasseCorrect) {
                return res.status(401).json({
                    message: "Email ou mot de passe incorrect."
                });
            }

            req.session.regenerate((erreurSession) => {
                if (erreurSession) {
                    return res.status(500).json({
                        message: "Impossible de sécuriser la session."
                    });
                }

                req.session.utilisateur = {
                    id: utilisateur.id,
                    nom: utilisateur.nom,
                    email: utilisateur.email,
                    role: utilisateur.role
                };

                req.session.save((erreurSauvegarde) => {
                    if (erreurSauvegarde) {
                        return res.status(500).json({
                            message: "Erreur lors de la création de la session."
                        });
                    }

                    res.json({
                        message: "Connexion réussie !",
                        utilisateur: req.session.utilisateur
                    });
                });
            });
        }
    );
});


/* =================================
   INFORMATIONS DE L'UTILISATEUR CONNECTÉ
================================= */


app.get("/api/mon-compte", verifierUtilisateur, async (req, res) => {

    try {

        console.log("ROUTE MON COMPTE AVEC BOUTIQUE EXECUTEE");

        const utilisateurId = req.session.utilisateur.id;

        const [resultats] = await connexion.promise().query(
            `SELECT
                u.id,
                u.nom,
                u.email,
                u.telephone,
                u.role,
                b.id AS boutique_id,
                b.nom AS boutique_nom,
                b.description AS boutique_description,
b.logo AS boutique_logo,
b.slogan AS boutique_slogan,
b.image_couverture AS boutique_couverture
            FROM utilisateurs u
            LEFT JOIN boutiques b ON b.vendeur_id = u.id
            WHERE u.id = ?`,
            [utilisateurId]
        );

        if (resultats.length === 0) {
            return res.status(404).json({
                message: "Utilisateur introuvable."
            });
        }

        res.json({
            ...resultats[0],
            boutique_lien: await liensBoutiques.lienDeLaBoutique(resultats[0].boutique_id)
        });

    } catch (erreur) {

        console.error("Erreur récupération du compte :", erreur);

        res.status(500).json({
            message: "Impossible de récupérer les informations du compte."
        });

    }

});



/* =================================
   DÉCONNEXION CLIENT OU VENDEUR
================================= */

app.post("/api/deconnexion", verifierUtilisateur, (req, res) => {
    delete req.session.utilisateur;

    req.session.save((erreur) => {
        if (erreur) {
            return res.status(500).json({
                message: "Erreur lors de la déconnexion."
            });
        }

        res.json({
            message: "Déconnexion réussie."
        });
    });
});

console.log("VERSION TEST SUIVI CHARGEE");
app.get("/api/ping-boutique", (req, res) => {
    res.send("LE BON SERVER.JS EST BIEN EXECUTE");
});
console.log("ROUTE BOUTIQUE CHARGEE");
app.get("/api/ping-boutique", (req, res) => {
    res.send("LE BON SERVER.JS EST BIEN EXECUTE");
});

console.log("DÉTAIL DES ROUTES :");

app.router.stack.forEach(route => {
    if (route.route) {
        console.log({
            chemin: route.route.path,
            methodes: route.route.methods
        });
    }
});
// Liens lisibles des boutiques : à garder après toutes les autres routes
app.use(liensBoutiques.router);

app.listen(port, () => {
    console.log(`Serveur lancé sur http://localhost:${port}`);
});
