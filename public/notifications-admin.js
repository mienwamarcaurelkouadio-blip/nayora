// Notifications de l'administration : liste sur le tableau de bord et alertes Chrome.
// Utilise echapperHTML() de admin_nayora.js.
(() => {
    const CLE = "nayora_activite_vue"; // ce que cet appareil a déjà vu
    const ICONES = { commande: "🛒", boutique: "🏪", inscription: "👤", statut: "📦" };

    const liste = document.getElementById("liste-activite");
    const compteur = document.getElementById("compteur-activite");
    const bouton = document.getElementById("btn-notifications");
    const titrePage = document.title;
    let nonLues = 0;

    function lireVu() {
        try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; }
    }

    function afficherCompteur() {
        compteur.textContent = nonLues;
        compteur.hidden = nonLues === 0;
        document.title = nonLues ? `(${nonLues}) ${titrePage}` : titrePage;
    }

    async function alerterChrome(evenements) {
        if (!("Notification" in window) || Notification.permission !== "granted") return;
        const enregistrement = await navigator.serviceWorker.ready;

        // Beaucoup de nouveautés d'un coup : une seule alerte
        const alertes = evenements.length > 3
            ? [{ cle: "groupe", titre: "NAYORA", texte: `${evenements.length} nouvelles activités` }]
            : evenements;

        alertes.forEach(a => enregistrement.showNotification(a.titre, { body: a.texte, tag: a.cle }));
    }

    async function actualiser() {
        try {
            const reponse = await fetch("/api/admin/activite", { cache: "no-store" });
            if (reponse.status === 401) { window.location.href = "/connexion"; return; }
            if (!reponse.ok) throw new Error("Activité indisponible");

            const activite = await reponse.json();
            const vu = lireVu();

            // Première visite : l'historique n'est pas une nouveauté
            const nouveautes = vu
                ? activite.filter(e => !vu.cles.includes(e.cle) && e.date >= vu.date)
                : [];

            localStorage.setItem(CLE, JSON.stringify({
                cles: activite.map(e => e.cle),
                date: activite[0]?.date || ""
            }));

            liste.innerHTML = activite.map(e => `
                <li class="list-group-item d-flex justify-content-between gap-3 px-0">
                    <span>${ICONES[e.type]} <strong>${echapperHTML(e.titre)}</strong><br>${echapperHTML(e.texte)}</span>
                    <small class="text-muted text-nowrap">${new Date(e.date).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}</small>
                </li>`).join("") || `<li class="list-group-item px-0">Aucune activité.</li>`;

            if (nouveautes.length) {
                nonLues += nouveautes.length;
                afficherCompteur();
                chargerStatistiques();
                await alerterChrome(nouveautes);
            }
        } catch (erreur) {
            console.error("Notifications :", erreur); // nouvel essai dans 10 secondes
        }
    }

    function afficherBouton() {
        bouton.hidden = !("Notification" in window) || Notification.permission === "granted";
        if ("Notification" in window && Notification.permission === "denied") {
            bouton.disabled = true;
            bouton.textContent = "Notifications bloquées dans Chrome";
        }
    }

    // Chrome n'accepte la demande d'autorisation qu'après un clic
    bouton.addEventListener("click", async () => {
        await Notification.requestPermission();
        afficherBouton();
        alerterChrome([{ cle: "test", titre: "NAYORA", texte: "Les notifications sont activées." }]);
    });

    document.getElementById("btn-activite-lue").addEventListener("click", () => {
        nonLues = 0;
        afficherCompteur();
    });

    navigator.serviceWorker?.register("/sw-notifications.js").catch(console.error);
    afficherBouton();
    actualiser();
    setInterval(actualiser, 10000);
})();
