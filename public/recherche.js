// Recherche de produits sur la page d'accueil.
// Les textes venant de la base sont insérés avec textContent (jamais innerHTML) :
// un vendeur ne peut donc pas injecter de code dans la page.

const formulaireRecherche = document.getElementById("formulaire-recherche");
const champRecherche = document.getElementById("champ-recherche");
const triRecherche = document.getElementById("tri-recherche");
const messageRecherche = document.getElementById("message-recherche");
const resultatsRecherche = document.getElementById("resultats-recherche");

// Numéro de la dernière recherche : ignore les réponses arrivées en retard.
let derniereRecherche = 0;

function creerElement(balise, classes, texte) {
    const element = document.createElement(balise);
    element.className = classes;
    if (texte !== undefined) element.textContent = texte;
    return element;
}

function creerCarte(produit) {
    const colonne = creerElement("div", "col-6 col-md-4 col-lg-3");
    const carte = creerElement("article", "boutique-card d-flex flex-column");

    const image = creerElement("img", "w-100");
    image.style.height = "180px";
    image.style.objectFit = "cover";
    image.alt = produit.nom;
    image.src = produit.image || "https://placehold.co/400x300?text=Produit";

    const prix = Number(produit.prix).toLocaleString("fr-FR") + " FCFA";
    const contenu = creerElement("div", "p-3 d-flex flex-column flex-grow-1");

    const lien = creerElement("a", "btn-nayora text-center mt-auto", "Voir dans la boutique");
    const id = encodeURIComponent(produit.boutique_id);
    lien.href = Number(produit.boutique_id) === 2
        ? "moodies.html?id=2"
        : `boutique.html?id=${id}`;

    contenu.append(
        creerElement("h3", "h6 fw-bold", produit.nom),
        creerElement("small", "text-muted", produit.boutique_nom),
        creerElement("strong", "my-2", Number(produit.prix_variable) ? "Dès " + prix : prix)
    );

    if (Number(produit.stock) <= 0) {
        contenu.append(creerElement("small", "text-danger mb-2", "Rupture de stock"));
    }

    contenu.append(lien);
    carte.append(image, contenu);
    colonne.append(carte);
    return colonne;
}

async function lancerRecherche() {
    const terme = champRecherche.value.trim();
    const numero = ++derniereRecherche;
    resultatsRecherche.replaceChildren();

    if (terme.length < 2) {
        messageRecherche.textContent = terme ? "Saisissez au moins 2 caractères." : "";
        return;
    }

    messageRecherche.textContent = "Recherche en cours...";

    try {
        const parametres = new URLSearchParams({ q: terme, tri: triRecherche.value });
        const reponse = await fetch("/api/recherche?" + parametres);
        const donnees = await reponse.json();

        if (numero !== derniereRecherche) return;
        if (!reponse.ok) throw new Error(donnees.message);

        messageRecherche.textContent = donnees.length
            ? `${donnees.length} produit(s) affiché(s)`
            : "Aucun produit trouvé.";
        resultatsRecherche.append(...donnees.map(creerCarte));

    } catch (erreur) {
        if (numero !== derniereRecherche) return;
        console.error(erreur);
        messageRecherche.textContent = "La recherche est momentanément indisponible.";
    }
}

formulaireRecherche.addEventListener("submit", (evenement) => {
    evenement.preventDefault();
    lancerRecherche();
});

triRecherche.addEventListener("change", lancerRecherche);
