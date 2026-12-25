

console.log("SCRIPT NAYORA ACTUEL CHARGÉ");

/* =================================
   1. IDENTIFIER LA BOUTIQUE
================================= */

const parametres = new URLSearchParams(window.location.search);
const chemin = window.location.pathname.toLowerCase();

const boutiqueId = parametres.get("id") ||
    (chemin.endsWith("/moodies.html") ? "2" : null);

let panier = JSON.parse(localStorage.getItem("panier")) || [];

const listeProduits = document.getElementById("liste-produits");
/* =================================
   2. AJOUTER AU PANIER
================================= */

function ajouterAuPanier(id, nom, prix) {

    // Relire le panier : il a pu changer sur une autre page ou un autre onglet
    panier = JSON.parse(localStorage.getItem("panier")) || [];

    // Un panier vide n'appartient à aucune boutique
    if (panier.length === 0) {
        localStorage.removeItem("boutique_panier");
    }

    if (boutiqueId) {

        const panierBoutique = localStorage.getItem("boutique_panier");

        if (panierBoutique && panierBoutique !== boutiqueId) {
            alert("Termine ta commande actuelle avant de changer de boutique.");
            return;
        }

        localStorage.setItem("boutique_panier", boutiqueId);
    }

    let produitExistant = panier.find(
        produit => Number(produit.id) === Number(id)
    );

    if (produitExistant) {
        produitExistant.quantite++;
    } else {
        panier.push({
            id,
            nom,
            prix,
            quantite: 1
        });
    }

    localStorage.setItem("panier", JSON.stringify(panier));

    alert(nom + " ajouté au panier !");
}


/* =================================
   3. CHARGER LES PRODUITS
================================= */

async function chargerProduits() {

    if (!listeProduits) return;

    try {

        let url = "/api/produits";

        if (boutiqueId) {
            url += "?boutique_id=" + encodeURIComponent(boutiqueId);
        }

        const reponse = await fetch(url);

        if (!reponse.ok) {
            throw new Error("Erreur de récupération des produits");
        }

       const tousLesProduits = await reponse.json();

const produits = boutiqueId
    ? tousLesProduits.filter(
        produit => String(produit.boutique_id) === String(boutiqueId)
      )
    : tousLesProduits;

initialiserOutils(produits);

    } catch (erreur) {

        console.error(erreur);

        listeProduits.innerHTML = `
            <div class="col-12 text-center text-danger">
                Impossible de charger les produits.
            </div>
        `;
    }
}


/* =================================
   RECHERCHE, TRI ET FAVORIS
================================= */

// Les favoris sont gardés dans le navigateur du client
function lireFavoris() {
    return JSON.parse(localStorage.getItem("favoris")) || [];
}

function basculerFavori(id) {
    const favoris = lireFavoris();
    const nouveaux = favoris.includes(id)
        ? favoris.filter(favori => favori !== id)
        : [...favoris, id];

    localStorage.setItem("favoris", JSON.stringify(nouveaux));
}

// Ignore les majuscules et les accents : "crepe" trouve "Crêpe"
function normaliser(texte) {
    return String(texte || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function initialiserOutils(produits) {

    if (produits.length === 0) {
        afficherProduits(produits);
        return;
    }

    const outils = document.createElement("div");
    outils.className = "row g-2 mb-4";
    outils.innerHTML = `
        <div class="col-md-6">
            <input type="search" class="form-control" id="recherche-produit"
                   placeholder="Rechercher un produit" aria-label="Rechercher un produit">
        </div>
        <div class="col-md-3">
            <select class="form-select" id="tri-produit" aria-label="Trier les produits">
                <option value="">Trier par</option>
                <option value="croissant">Prix croissant</option>
                <option value="decroissant">Prix décroissant</option>
            </select>
        </div>
        <div class="col-md-3">
            <button type="button" class="btn btn-outline-secondary w-100"
                    id="filtre-favoris" aria-pressed="false">♡ Mes favoris</button>
        </div>
    `;
    listeProduits.before(outils);

    const recherche = outils.querySelector("#recherche-produit");
    const tri = outils.querySelector("#tri-produit");
    const filtre = outils.querySelector("#filtre-favoris");
    let favorisSeulement = false;

    function actualiser() {
        const terme = normaliser(recherche.value.trim());
        const favoris = lireFavoris();

        const resultats = produits.filter(produit =>
            normaliser(produit.nom + " " + (produit.description || "")).includes(terme) &&
            (!favorisSeulement || favoris.includes(Number(produit.id)))
        );

        if (tri.value) {
            const sens = tri.value === "croissant" ? 1 : -1;
            resultats.sort((a, b) => sens * (Number(a.prix) - Number(b.prix)));
        }

        afficherProduits(resultats, actualiser);

        if (resultats.length === 0) {
            listeProduits.innerHTML =
                '<div class="col-12 text-center"><p>Aucun produit trouvé.</p></div>';
        }
    }

    recherche.addEventListener("input", actualiser);
    tri.addEventListener("change", actualiser);
    filtre.addEventListener("click", () => {
        favorisSeulement = !favorisSeulement;
        filtre.classList.toggle("active", favorisSeulement);
        filtre.setAttribute("aria-pressed", String(favorisSeulement));
        actualiser();
    });

    actualiser();
}


/* =================================
   4. AFFICHER LES PRODUITS
================================= */

function afficherProduits(produits, actualiser) {

    listeProduits.innerHTML = "";

    if (produits.length === 0) {

        listeProduits.innerHTML = `
            <div class="col-12 text-center">
                <p>Cette boutique ne propose pas encore de produits.</p>
            </div>
        `;

        return;
    }

    produits.forEach(produit => {

        const carte = document.createElement("div");
        carte.className = "col-md-4";

        carte.innerHTML = `
            <div class="card h-100 shadow-sm">

                <img
                    class="card-img-top"
                    alt="Image du produit"
                    style="height:220px; object-fit:cover;"
                >

                <div class="card-body text-center">

                    <h5 class="card-title"></h5>

                    <p class="card-text"></p>

                    <h5 class="text-warning prix-produit"></h5>

                    <button type="button" class="btn btn-link bouton-favori d-block mx-auto mb-2"></button>

                    <button class="btn btn-warning bouton-panier">
                        Ajouter au panier
                    </button>

                </div>
            </div>
        `;

        const image = carte.querySelector("img");
        image.src = produit.image || "https://placehold.co/400x300?text=Produit";

        carte.querySelector(".card-title").textContent = produit.nom;
        carte.querySelector(".card-text").textContent = produit.description || "";

        carte.querySelector(".prix-produit").textContent =
            Number(produit.prix).toLocaleString("fr-FR") + " FCFA";

        const favori = carte.querySelector(".bouton-favori");
        const estFavori = lireFavoris().includes(Number(produit.id));
        favori.textContent = estFavori ? "♥ Retirer des favoris" : "♡ Ajouter aux favoris";
        favori.addEventListener("click", () => {
            basculerFavori(Number(produit.id));
            actualiser?.();
        });

        const bouton = carte.querySelector(".bouton-panier");

        if (Number(produit.stock) <= 0) {
            bouton.disabled = true;
            bouton.textContent = "Rupture de stock";
        } else {
            bouton.addEventListener("click", () => {
                ajouterAuPanier(
                    produit.id,
                    produit.nom,
                    Number(produit.prix)
                );
            });
        }

        listeProduits.appendChild(carte);
    });
}


/* =================================
   5. CHARGER LES INFORMATIONS BOUTIQUE
================================= */

async function chargerBoutique() {

    const nom = document.getElementById("boutique-nom");

    // Ne rien faire sur index.html
    if (!boutiqueId || !nom) return;

    try {

        const reponse = await fetch(
            `/api/boutiques/${encodeURIComponent(boutiqueId)}`
        );

        if (!reponse.ok) {
            throw new Error("Boutique introuvable");
        }

        const boutique = await reponse.json();

        nom.textContent = boutique.nom;

        // PERSONNALISATION DE LA BOUTIQUE
const estAtelier = boutiqueId === "1";

// Slogan principal
const heroTag = document.querySelector(".hero-tag");

// Titres et descriptions de la collection
const labels = document.querySelectorAll(".section-label");
const titres = document.querySelectorAll(".section-title");
const descriptions = document.querySelectorAll(".section-description");

// Pied de page
const footerTitre = document.querySelector("footer h5");
const footerDescription = document.querySelector("footer p");

if (heroTag) {
    heroTag.textContent = boutique.slogan ||
        (estAtelier
            ? "DES SOUVENIRS QUI RESTENT"
            : "BIENVENUE DANS NOTRE BOUTIQUE");
}

if (!estAtelier) {
    if (labels[1]) labels[1].textContent = "Nos produits";

    if (titres[1]) {
        titres[1].textContent = "Découvrez nos produits";
    }

    if (descriptions[1]) {
        descriptions[1].textContent =
            boutique.description || "Découvrez les produits proposés par cette boutique.";
    }
}

if (footerTitre) {
    footerTitre.textContent = boutique.nom;
}

if (footerDescription) {
    footerDescription.textContent = estAtelier
        ? "Chaque image raconte une histoire. Gardez-la précieusement."
        : "Merci de faire confiance à " + boutique.nom + ".";
}


        document.getElementById("boutique-description").textContent =
            boutique.description || "Bienvenue dans notre boutique.";

        const logo = document.getElementById("boutique-logo");

// Réserver le décor Atelier à la boutique n°1
document.body.classList.toggle("boutique-atelier", boutiqueId === "1");

// Afficher le logo correspondant à la boutique
if (logo) {
    if (boutique.logo) {
        logo.src = boutique.logo;
        logo.style.display = "inline-block";
    } else if (boutiqueId === "1") {
        logo.src = "logo atelier 2.jpeg";
        logo.style.display = "inline-block";
    } else {
        logo.removeAttribute("src");
        logo.style.display = "none";
    }
}

// Afficher l'image de couverture personnalisée
const hero = document.querySelector(".boutique-hero");

if (hero && boutique.image_couverture) {
    hero.style.backgroundImage = `
        linear-gradient(
            110deg,
            rgba(35, 12, 23, .75),
            rgba(75, 25, 45, .45),
            rgba(35, 12, 23, .75)
        ),
        url("${boutique.image_couverture}")
    `;
    hero.style.backgroundSize = "cover";
    hero.style.backgroundPosition = "center";
    hero.style.backgroundRepeat = "no-repeat";
}

        document.title = boutique.nom + " | NAYORA";

        const contact = document.getElementById("boutique-contact");

        if (boutique.telephone) {

            const telephone = boutique.telephone.replace(/\D/g, "");

            contact.href = `https://wa.me/${telephone}`;
            contact.hidden = false;
        }

    } catch (erreur) {

        console.error("Erreur boutique :", erreur);

        nom.textContent = "Boutique introuvable";

        document.getElementById("boutique-description").textContent =
            "Impossible de récupérer les informations de cette boutique.";
    }
}


/* =================================
   6. LANCER LES CHARGEMENTS
================================= */

chargerBoutique();
chargerProduits();


/* =================================
   7. ENVOI DE PHOTO ATELIER
================================= */

const sectionPhoto = document.getElementById("section-photo");
const inputPhoto = document.getElementById("photo-client");
const apercuPhoto = document.getElementById("apercu-photo");
const boutonPhoto = document.getElementById("bouton-envoyer-photo");
const messagePhoto = document.getElementById("message-photo");

if (["1", "30001"].includes(boutiqueId) && sectionPhoto) {
    sectionPhoto.style.display = "block";
}

if (inputPhoto) {

    inputPhoto.addEventListener("change", () => {

        const fichier = inputPhoto.files[0];

        if (!fichier) return;

        if (fichier.size > 5 * 1024 * 1024) {
            alert("La photo ne doit pas dépasser 5 Mo.");
            inputPhoto.value = "";
            apercuPhoto.style.display = "none";
            return;
        }

        if (!["image/jpeg", "image/png", "image/webp"].includes(fichier.type)) {
            alert("Choisissez une image JPG, PNG ou WEBP.");
            inputPhoto.value = "";
            apercuPhoto.style.display = "none";
            return;
        }

        apercuPhoto.src = URL.createObjectURL(fichier);
        apercuPhoto.style.display = "block";

        messagePhoto.textContent = "";
    });
}

if (boutonPhoto) {


boutonPhoto.addEventListener("click", async () => {

    console.log("BOUTON PHOTO CLIQUÉ");

    const fichier = inputPhoto.files[0];

    if (!fichier) {
        alert("Veuillez sélectionner une photo.");
        return;
    }

    const formulaire = new FormData();
    formulaire.append("photo", fichier);

    boutonPhoto.disabled = true;
    boutonPhoto.textContent = "Envoi en cours...";
    messagePhoto.textContent = "";

    try {

        const reponse = await fetch("/api/upload-photo", {
            method: "POST",
            body: formulaire
        });

        const resultat = await reponse.json();

        if (!reponse.ok) {
            throw new Error(resultat.message || "Erreur pendant l'envoi.");
        }

        localStorage.setItem("photo_personnalisee", resultat.photoUrl);
        choixTailleCadre.style.display = "block";

        messagePhoto.textContent = "Photo envoyée avec succès ! Vous pouvez choisir votre cadre.";
        messagePhoto.style.color = "green";

        boutonPhoto.textContent = "Photo envoyée";

    } catch (erreur) {

        console.error("ERREUR PHOTO :", erreur);

        messagePhoto.textContent = erreur.message;
        messagePhoto.style.color = "red";

        boutonPhoto.disabled = false;
        boutonPhoto.textContent = "Réessayer";

    }

});

}

// =================================
// CHOIX DE LA TAILLE DU CADRE
// =================================

const choixTailleCadre = document.getElementById("choix-taille-cadre");
const messageTailleCadre = document.getElementById("message-taille-cadre");
const boutonsCadre = document.querySelectorAll(".choix-cadre");

const boutonAjouterCadre = document.getElementById("ajouter-cadre-personnalise");
const affichagePrixCadre = document.getElementById("prix-cadre");

const prixFormats = {
    A4: 7500,
    A3: 10000,
    A2: 18000
};

if (boutonsCadre.length > 0) {

    boutonsCadre.forEach(bouton => {

        bouton.addEventListener("click", () => {

            const taille = bouton.dataset.taille;

            localStorage.setItem("taille_cadre", taille);
            if (affichagePrixCadre) {
    affichagePrixCadre.textContent =
        prixFormats[taille].toLocaleString("fr-FR") + " FCFA";
}

if (boutonAjouterCadre) {
    boutonAjouterCadre.disabled = false;
}

            boutonsCadre.forEach(b => {
                b.classList.remove("btn-dark");
                b.classList.add("btn-outline-dark");
            });

            bouton.classList.remove("btn-outline-dark");
            bouton.classList.add("btn-dark");

            messageTailleCadre.textContent =
                `Vous avez choisi le format ${taille}.`;

            messageTailleCadre.style.color = "green";

        });

    });

}

// =================================
// AJOUTER LE CADRE PERSONNALISÉ AU PANIER
// =================================

if (boutonAjouterCadre) {

    boutonAjouterCadre.addEventListener("click", () => {

        const photo = localStorage.getItem("photo_personnalisee");
        const taille = localStorage.getItem("taille_cadre");

        if (!photo) {
            alert("Veuillez d'abord envoyer votre photo.");
            return;
        }

        if (!taille || !prixFormats[taille]) {
            alert("Veuillez choisir la taille de votre cadre.");
            return;
        }

        const prix = prixFormats[taille];

        const produitCadreId = boutiqueId === "30001" ? 120005 : 30005;

ajouterAuPanier(
    produitCadreId,
    `Cadre photo personnalisé ${taille}`,
    prix
);
        boutonAjouterCadre.textContent = "Cadre ajouté au panier";
    });

}
