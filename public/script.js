

console.log("SCRIPT NAYORA ACTUEL CHARGÉ");
/* =================================
   1. IDENTIFIER LA BOUTIQUE
================================= */

const parametres = new URLSearchParams(window.location.search);
const boutiqueId = parametres.get("id") || (window.location.pathname.endsWith("/moodies.html") ? "2" : null);

let panier = JSON.parse(localStorage.getItem("panier")) || [];

const listeProduits = document.getElementById("liste-produits");


/* =================================
   2. AJOUTER AU PANIER
================================= */

function ajouterAuPanier(id, nom, prix) {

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

        const produits = await reponse.json();

        afficherProduits(produits);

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
   4. AFFICHER LES PRODUITS
================================= */

function afficherProduits(produits) {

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

        document.getElementById("boutique-description").textContent =
            boutique.description || "Bienvenue dans notre boutique.";

        const logo = document.getElementById("boutique-logo");

        if (boutique.logo) {
            logo.src = boutique.logo;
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

if (boutiqueId === "1" && sectionPhoto) {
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
