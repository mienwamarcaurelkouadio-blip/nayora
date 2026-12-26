// Applique les couleurs et le style choisis par le vendeur.
// Sur la page boutique : au chargement. Dans l'espace vendeur : pour l'aperçu.
(() => {
    const STYLES = {
        elegant: { police: "'Playfair Display', serif", rayon: "18px", bouton: "25px", bord: "1px" },
        moderne: { police: "'DM Sans', sans-serif", rayon: "6px", bouton: "6px", bord: "1px" },
        colore: { police: "'DM Sans', sans-serif", rayon: "28px", bouton: "30px", bord: "3px" }
    };

    // ---------- Lisibilité : le texte s'adapte aux couleurs choisies ----------
    // Luminosité d'une couleur "#RRGGBB" : 0 = noir, 1 = blanc (formule du W3C).
    function luminosite(couleur) {
        const [r, v, b] = [1, 3, 5].map(i => {
            const c = parseInt(couleur.slice(i, i + 2), 16) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * r + 0.7152 * v + 0.0722 * b;
    }

    const contraste = (a, b) => {
        const [clair, fonce] = [luminosite(a), luminosite(b)].sort((x, y) => y - x);
        return (clair + 0.05) / (fonce + 0.05);
    };

    // Blanc ou noir : celui qui se lit le mieux sur cette couleur
    const texteSur = couleur =>
        contraste(couleur, "#ffffff") >= contraste(couleur, "#000000") ? "#ffffff" : "#000000";

    // Garder la couleur du vendeur pour un titre seulement si elle reste lisible
    const titreSur = (principale, fond) =>
        contraste(principale, fond) >= 3 ? principale : texteSur(fond);

    // ---------- Page de la boutique ----------
    const id = window.BOUTIQUE_ID || new URLSearchParams(location.search).get("id");
    const hero = document.querySelector(".boutique-hero");

    if (hero && id) {
        fetch(`/api/boutiques/${encodeURIComponent(id)}/apparence`)
            .then(reponse => reponse.ok ? reponse.json() : null)
            .then(a => {
                if (!a || !STYLES[a.style]) return;
                const s = STYLES[a.style];
                const p = a.couleur_principale;
                const f = a.couleur_fond;
                const surP = texteSur(p);
                const surF = texteSur(f);
                const css = document.createElement("style");
                css.textContent = `
                    :root { --bordeaux: ${p}; --creme: ${a.couleur_fond}; }
                    h1, h2, h3, h4, h5, .navbar-brand { font-family: ${s.police} !important; }
                    .boutique-hero, body.boutique-atelier .boutique-hero { background-color: ${p}; }
                    body:not(.boutique-atelier) .boutique-hero:not([style*="url"]) { background-image: none; }
                    body:not(.boutique-atelier) .boutique-hero:not([style*="url"]) :is(#boutique-nom, #boutique-description, .hero-tag) {
                        color: ${surP} !important; text-shadow: none;
                    }
                    .products-section .section-label, .products-section .section-title {
                        color: ${titreSur(p, f)};
                    }
                    .products-section .section-description { color: ${surF}; }
                    #liste-produits > div:not(:has(.card)) { color: ${surF}; }
                    #liste-produits .card-title { color: ${titreSur(p, "#ffffff")}; }
                    .products-section { background: ${a.couleur_fond}; }
                    #liste-produits .card { border: ${s.bord} solid ${p}33; border-radius: ${s.rayon}; }
                    #liste-produits .btn, #liste-produits button, .btn-contact {
                        background: ${p}; color: ${surP}; border-color: ${titreSur(p, "#ffffff")};
                        border-radius: ${s.bouton};
                    }
                    #liste-produits .btn:hover, #liste-produits button:hover, .btn-contact:hover {
                        background: ${p}; color: ${surP}; filter: brightness(.9);
                    }
                    footer { background: ${p}; }
                    footer h5, footer p { color: ${surP}; }
                `;
                document.head.append(css);
            })
            .catch(console.error);
    }

    // ---------- Espace vendeur : aperçu et enregistrement ----------
    const formulaire = document.getElementById("form-apparence");
    if (!formulaire) return;

    const principale = document.getElementById("apparence-principale");
    const fond = document.getElementById("apparence-fond");
    const style = document.getElementById("apparence-style");
    const message = document.getElementById("message-apparence");
    const apercu = document.getElementById("apercu-apparence");
    const titre = apercu.querySelector("h5");
    const bouton = apercu.querySelector("span");

    function actualiser() {
        const s = STYLES[style.value];
        apercu.style.background = fond.value;
        apercu.style.borderRadius = s.rayon;
        apercu.style.border = `${s.bord} solid ${principale.value}`;
        titre.style.color = titreSur(principale.value, fond.value);
        titre.style.fontFamily = s.police;
        bouton.style.background = principale.value;
        bouton.style.color = texteSur(principale.value);
        bouton.style.borderRadius = s.bouton;
    }

    formulaire.addEventListener("input", actualiser);

    // Préremplir avec l'apparence déjà enregistrée
    fetch("/api/mon-compte")
        .then(reponse => reponse.ok ? reponse.json() : null)
        .then(compte => compte?.boutique_id
            ? fetch(`/api/boutiques/${compte.boutique_id}/apparence`).then(r => r.json())
            : null)
        .then(a => {
            if (a) {
                principale.value = a.couleur_principale;
                fond.value = a.couleur_fond;
                style.value = a.style;
            }
            actualiser();
        })
        .catch(console.error);

    formulaire.addEventListener("submit", async evenement => {
        evenement.preventDefault();
        message.textContent = "Enregistrement...";

        try {
            const reponse = await fetch("/api/vendeur/apparence", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    couleur_principale: principale.value,
                    couleur_fond: fond.value,
                    style: style.value
                })
            });
            const donnees = await reponse.json();
            message.textContent = donnees.message;
        } catch (erreur) {
            console.error(erreur);
            message.textContent = "Connexion impossible. Réessayez.";
        }
    });

    actualiser();
})();
