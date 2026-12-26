
/* =========================================
   TABLEAU DE BORD ADMINISTRATEUR NAYORA
========================================= */

const message = document.getElementById("message");


// =========================================
// OUTILS
// =========================================

function echapperHTML(texte) {
    return String(texte ?? "").replace(/[&<>"']/g, caractere => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[caractere]);
}

function afficherMessage(texte, type = "success") {
    message.innerHTML = `
        <div class="alert alert-${type}">
            ${echapperHTML(texte)}
        </div>
    `;

    setTimeout(() => {
        message.innerHTML = "";
    }, 4000);
}

async function requete(url, options = {}) {
    const reponse = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...options.headers
        }
    });

    const donnees = await reponse.json().catch(() => ({}));

    if (reponse.status === 401) {
        window.location.href = "/connexion";
        throw new Error("Session administrateur expirée.");
    }

    if (!reponse.ok) {
        throw new Error(donnees.message || "Une erreur est survenue.");
    }

    return donnees;
}



// =========================================
// NAVIGATION
// =========================================

document.querySelectorAll("[data-section]").forEach(bouton => {

    bouton.addEventListener("click", () => {

        const section = bouton.dataset.section;

        // Masquer toutes les sections
        document.querySelectorAll(".section").forEach(element => {
            element.classList.remove("active");
        });

        // Afficher la section sélectionnée
        const sectionChoisie = document.getElementById(section);

        if (sectionChoisie) {
            sectionChoisie.classList.add("active");
        }

        // Actualiser le bouton actif
        document.querySelectorAll("[data-section]").forEach(element => {
            element.classList.remove("active");
        });

        bouton.classList.add("active");

        // Charger les données de la section
        if (section === "commandes") chargerCommandes();
        if (section === "boutiques") chargerBoutiques();
        if (section === "commissions") chargerCommissions();
        if (section === "utilisateurs") chargerUtilisateurs();
        if (section === "administrateurs") chargerAdministrateurs();

    });

});

// =========================================
// STATISTIQUES
// =========================================

async function chargerStatistiques() {

    try {
        const stats = await requete("/api/statistiques");

        document.getElementById("stat-commandes").textContent =
            stats.nombre_commandes ?? 0;

        document.getElementById("stat-ca").textContent =
            `${Number(stats.chiffre_affaires || 0).toLocaleString("fr-FR")} F`;

        document.getElementById("stat-attente").textContent =
            stats.commandes_attente ?? 0;

        document.getElementById("stat-livrees").textContent =
            stats.commandes_livrees ?? 0;

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
}


// =========================================
// COMMANDES ET PHOTOS PERSONNALISÉES
// =========================================


async function chargerCommandes() {

    const tableau = document.getElementById("table-commandes");
    const filtre = document.getElementById("filtre-boutique-commandes");

    tableau.innerHTML = `
        <tr><td colspan="8" class="text-center">Chargement...</td></tr>
    `;

    try {

        // Charger les boutiques
        const boutiqueSelectionnee = filtre.value || "toutes";
        const boutiques = await requete("/api/admin/boutiques");

        filtre.innerHTML = `
            <option value="toutes">Toutes les boutiques</option>
        `;

        boutiques.forEach(boutique => {
            filtre.innerHTML += `
                <option value="${boutique.id}">
                    ${echapperHTML(boutique.nom)}
                </option>
            `;
        });

        // Conserver la sélection actuelle
        filtre.value = boutiques.some(
            boutique => String(boutique.id) === boutiqueSelectionnee
        ) ? boutiqueSelectionnee : "toutes";

        // Actualiser le tableau au changement de boutique
        filtre.onchange = () => chargerCommandes();

        // Charger les commandes
        const commandes = await requete("/api/commandes");

        // Filtrer les commandes
        const commandesAffichees = filtre.value === "toutes"
            ? commandes
            : commandes.filter(commande =>
                (commande.produits || []).some(produit =>
                    String(produit.boutique_id) === filtre.value
                )
            );

        tableau.innerHTML = "";

        if (!commandesAffichees.length) {
            tableau.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center">
                        Aucune commande pour cette boutique.
                    </td>
                </tr>
            `;
            return;
        }

        commandesAffichees.forEach(commande => {

            // Ne montrer que les produits de la boutique choisie
            const produitsFiltres = filtre.value === "toutes"
                ? commande.produits || []
                : (commande.produits || []).filter(produit =>
                    String(produit.boutique_id) === filtre.value
                );

            const produits = produitsFiltres
                .map(produit =>
                    `${echapperHTML(produit.nom)} × ${produit.quantite}`
                ).join("<br>");

            const personnalisation = commande.photo_personnalisee_url
                ? `
                    <a href="${echapperHTML(commande.photo_personnalisee_url)}"
                       target="_blank" rel="noopener noreferrer">
                        <img
                            src="${echapperHTML(commande.photo_personnalisee_url)}"
                            alt="Photo personnalisée"
                            style="width:65px;height:65px;object-fit:cover;border-radius:8px;"
                        >
                    </a>
                    <div>${echapperHTML(commande.taille_cadre || "Taille non précisée")}</div>
                `
                : "Aucune personnalisation";

                const paiement = `
    <div><strong>${echapperHTML(commande.mode_paiement || "Non précisé")}</strong></div>
    <div class="small">
        Statut : ${echapperHTML(commande.statut_paiement || "Non requis")}
    </div>
    ${
        commande.mode_paiement === "Wave"
        ? `
            <div class="small">
                Référence : ${echapperHTML(commande.reference_paiement || "Non renseignée")}
            </div>
            ${
                commande.statut_paiement === "À vérifier"
                ? `
                    <button
                        class="btn btn-success btn-sm mt-2"
                        onclick="confirmerPaiement(${Number(commande.id)})">
                        Confirmer le paiement
                    </button>
                `
                : ""
            }
        `
        : ""
    }
`;

            tableau.innerHTML += `
                <tr>
                    <td>#${commande.id}</td>
                    <td>
                        <strong>${echapperHTML(commande.nom_client)}</strong>
                        <div class="small text-muted">${produits}</div>
                    </td>
                    <td>${echapperHTML(commande.telephone)}</td>
                    <td>${Number(commande.total || 0).toLocaleString("fr-FR")} F</td>
<td>${paiement}</td>
<td>${echapperHTML(commande.statut)}</td>
                    <td>${personnalisation}</td>
                    <td>${commande.date_commande
                        ? new Date(commande.date_commande).toLocaleDateString("fr-FR")
                        : "—"}</td>
                </tr>
            `;
        });

    } catch (erreur) {

        tableau.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-danger">
                    ${echapperHTML(erreur.message)}
                </td>
            </tr>
        `;
    }
}

// =========================================
// BOUTIQUES
// =========================================

async function chargerBoutiques() {

    const tableau = document.getElementById("table-boutiques");

    tableau.innerHTML = `
        <tr><td colspan="5" class="text-center">Chargement...</td></tr>
    `;

    try {

        const boutiques = await requete("/api/admin/boutiques");

        tableau.innerHTML = "";

        if (!boutiques.length) {
            tableau.innerHTML = `
                <tr><td colspan="5" class="text-center">Aucune boutique.</td></tr>
            `;
            return;
        }

        boutiques.forEach(boutique => {

            tableau.innerHTML += `
                <tr>
                    <td>
                        <strong>${echapperHTML(boutique.nom)}</strong>
                        <div class="small text-muted">ID : ${boutique.id}</div>
                    </td>
                    <td>${echapperHTML(boutique.vendeur_nom)}</td>
                    <td>
                        ${echapperHTML(boutique.vendeur_email)}
                        <div class="small text-muted">${echapperHTML(boutique.vendeur_telephone)}</div>
                    </td>
                    <td>${echapperHTML(boutique.statut)}</td>
                    <td>
                        <button class="btn btn-sm ${boutique.statut === "active" ? "btn-outline-danger" : "btn-success"}"
                                onclick="changerStatutBoutique(${Number(boutique.id)}, '${boutique.statut === "active" ? "suspendue" : "active"}')">
                            ${boutique.statut === "active" ? "Suspendre" : "Réactiver"}
                        </button>
                    </td>
                </tr>
            `;
        });

    } catch (erreur) {
        tableau.innerHTML = `
            <tr><td colspan="4" class="text-center text-danger">
                ${echapperHTML(erreur.message)}
            </td></tr>
        `;
    }
}


// =========================================
// UTILISATEURS
// =========================================

async function chargerUtilisateurs() {

    const tableau = document.getElementById("table-utilisateurs");

    tableau.innerHTML = `
        <tr><td colspan="5" class="text-center">Chargement...</td></tr>
    `;

    try {

        const utilisateurs = await requete("/api/admin/utilisateurs");

        tableau.innerHTML = "";

        if (!utilisateurs.length) {
            tableau.innerHTML = `
                <tr><td colspan="5" class="text-center">Aucun utilisateur.</td></tr>
            `;
            return;
        }

        utilisateurs.forEach(utilisateur => {

            tableau.innerHTML += `
                <tr>
                    <td>${echapperHTML(utilisateur.nom)}</td>
                    <td>${echapperHTML(utilisateur.email)}</td>
                    <td>${echapperHTML(utilisateur.telephone || "—")}</td>
                    <td>${echapperHTML(utilisateur.role)}</td>
                    <td>${utilisateur.date_creation
                        ? new Date(utilisateur.date_creation).toLocaleDateString("fr-FR")
                        : "—"}</td>
                </tr>
            `;
        });

    } catch (erreur) {
        tableau.innerHTML = `
            <tr><td colspan="5" class="text-center text-danger">
                ${echapperHTML(erreur.message)}
            </td></tr>
        `;
    }
}


// =========================================
// ADMINISTRATEURS
// =========================================

async function chargerAdministrateurs() {

    const tableau = document.getElementById("table-administrateurs");

    tableau.innerHTML = `
        <tr><td colspan="4" class="text-center">Chargement...</td></tr>
    `;

    try {

        const administrateurs = await requete("/api/admin/administrateurs");

        tableau.innerHTML = "";

        administrateurs.forEach(admin => {

            tableau.innerHTML += `
                <tr>
                    <td>${admin.id}</td>
                    <td>${echapperHTML(admin.nom)}</td>
                    <td>${echapperHTML(admin.email)}</td>
                    <td>
                        <button
                            class="btn btn-sm btn-danger"
                            onclick="supprimerAdministrateur(${admin.id})">
                            Supprimer
                        </button>
                    </td>
                </tr>
            `;
        });

    } catch (erreur) {
        tableau.innerHTML = `
            <tr><td colspan="4" class="text-center text-danger">
                ${echapperHTML(erreur.message)}
            </td></tr>
        `;
    }
}


async function changerStatutBoutique(id, statut) {
    const question = statut === "suspendue"
        ? "Suspendre cette boutique ? Elle ne sera plus visible par les clients."
        : "Réactiver cette boutique ?";

    if (!confirm(question)) return;

    try {
        const resultat = await requete(`/api/admin/boutiques/${id}/statut`, {
            method: "PUT",
            body: JSON.stringify({ statut })
        });

        afficherMessage(resultat.message);
        chargerBoutiques();

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
}


// =========================================
// COMMISSIONS
// =========================================

async function chargerCommissions() {
    const tableau = document.getElementById("table-commissions");
    const fcfa = montant => `${Number(montant).toLocaleString("fr-FR")} F`;

    try {
        const { boutiques } = await requete("/api/admin/commissions");

        document.getElementById("total-commissions").textContent =
            fcfa(boutiques.reduce((total, b) => total + b.commission, 0));

        tableau.innerHTML = boutiques.length
            ? boutiques.map(b => `
                <tr>
                    <td>${echapperHTML(b.nom)}</td>
                    <td>${Number(b.ventes)}</td>
                    <td>${fcfa(b.total_ventes)}</td>
                    <td><strong>${fcfa(b.commission)}</strong></td>
                </tr>
            `).join("")
            : `<tr><td colspan="4" class="text-center">Aucune vente livrée.</td></tr>`;

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
}


// =========================================
// AJOUTER UN ADMINISTRATEUR
// =========================================

document.getElementById("form-admin").addEventListener("submit", async evenement => {

    evenement.preventDefault();

    const nom = document.getElementById("admin-nom").value.trim();
    const email = document.getElementById("admin-email").value.trim();
    const motDePasse = document.getElementById("admin-password").value;

    try {

        const resultat = await requete("/api/admin/administrateurs", {
            method: "POST",
            body: JSON.stringify({ nom, email, motDePasse })
        });

        afficherMessage(resultat.message);
        evenement.target.reset();
        chargerAdministrateurs();

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
});


// =========================================
// SUPPRIMER UN ADMINISTRATEUR
// =========================================

async function supprimerAdministrateur(id) {

    if (!confirm("Voulez-vous vraiment supprimer cet administrateur ?")) {
        return;
    }

    try {

        const resultat = await requete(`/api/admin/administrateurs/${id}`, {
            method: "DELETE"
        });

        afficherMessage(resultat.message);
        chargerAdministrateurs();

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
}


// =========================================
// DÉCONNEXION
// =========================================

document.getElementById("btn-deconnexion").addEventListener("click", async () => {

    try {
        await requete("/api/admin/deconnexion", {
            method: "POST"
        });

        window.location.href = "/connexion";

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
});


// =========================================
// INITIALISATION
// =========================================

async function initialiserDashboard() {

    try {
        await chargerStatistiques();
        await chargerCommandes();
    } catch (erreur) {
        console.error(erreur);
    }
}

initialiserDashboard();
async function confirmerPaiement(id) {

    const confirmation = confirm(
        "As-tu vérifié dans ton application Wave que l'argent est réellement arrivé ?"
    );

    if (!confirmation) return;

    try {
        const resultat = await requete(`/api/commandes/${id}/paiement`, {
            method: "PUT"
        });

        afficherMessage(resultat.message, "success");

        await chargerCommandes();

    } catch (erreur) {
        afficherMessage(erreur.message, "danger");
    }
}