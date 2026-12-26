// Effet « manga » : les photos se reconstituent à partir d'éclats en 3D.
// MODE TEST : ajouter ?effet=manga à l'adresse pour l'activer, ?effet=off pour l'arrêter.
(() => {
    const demande = new URLSearchParams(location.search).get("effet");
    if (demande === "manga") sessionStorage.setItem("effet", "manga");
    if (demande === "off") sessionStorage.removeItem("effet");

    if (sessionStorage.getItem("effet") !== "manga") return;
    // Respecter les personnes qui ont désactivé les animations sur leur appareil
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const CIBLES = "#liste-produits .card img, .boutique-card img";
    const COLONNES = 6;
    const LIGNES = 6;
    const hasard = max => (Math.random() - 0.5) * 2 * max;

    function creer(styles) {
        const element = document.createElement("div");
        Object.assign(element.style, styles);
        return element;
    }

    function reconstituer(image) {
        if (image.dataset.enCours) return;
        const cadre = image.getBoundingClientRect();
        if (!cadre.width || !image.naturalWidth) return;
        image.dataset.enCours = "1";
        image.style.opacity = "0";

        // Calque placé par-dessus la page : les éclats peuvent sortir de la carte
        const scene = creer({
            position: "absolute", pointerEvents: "none", zIndex: "900",
            left: cadre.left + scrollX + "px", top: cadre.top + scrollY + "px",
            width: cadre.width + "px", height: cadre.height + "px",
            perspective: "700px"
        });

        // Traits de vitesse, comme dans une case de manga
        const traits = creer({
            position: "absolute", inset: "-25%", borderRadius: "50%",
            background: "repeating-conic-gradient(#111 0 1deg, transparent 1deg 9deg)",
            maskImage: "radial-gradient(transparent 35%, #000 70%)",
            webkitMaskImage: "radial-gradient(transparent 35%, #000 70%)"
        });
        scene.append(traits);
        traits.animate(
            [{ opacity: 0, transform: "scale(1.6)" }, { opacity: .55, offset: .4 },
             { opacity: 0, transform: "scale(.8) rotate(25deg)" }],
            { duration: 1400, fill: "forwards" }
        );

        // Même recadrage que l'image d'origine (object-fit: cover)
        const echelle = Math.max(cadre.width / image.naturalWidth, cadre.height / image.naturalHeight);
        const largeur = image.naturalWidth * echelle;
        const hauteur = image.naturalHeight * echelle;
        const l = cadre.width / COLONNES;
        const h = cadre.height / LIGNES;

        for (let y = 0; y < LIGNES; y++) {
            for (let x = 0; x < COLONNES; x++) {
                const eclat = creer({
                    position: "absolute", left: x * l + "px", top: y * h + "px",
                    width: l + 1 + "px", height: h + 1 + "px",
                    backgroundImage: `url("${image.currentSrc}")`,
                    backgroundSize: `${largeur}px ${hauteur}px`,
                    backgroundPosition:
                        `${(cadre.width - largeur) / 2 - x * l}px ${(cadre.height - hauteur) / 2 - y * h}px`
                });
                scene.append(eclat);
                eclat.animate([
                    {
                        opacity: 0,
                        transform: `translate3d(${hasard(260)}px, ${hasard(260)}px, ${hasard(400)}px)
                            rotateX(${hasard(540)}deg) rotateY(${hasard(540)}deg)`
                    },
                    { opacity: 1, offset: .25 },
                    { opacity: 1, transform: "none" }
                ], {
                    duration: 900, delay: Math.random() * 350,
                    easing: "cubic-bezier(.2,.9,.25,1.1)", fill: "both"
                });
            }
        }

        document.body.append(scene);

        // Fin : on remet la vraie image, avec un flash et une secousse
        setTimeout(() => {
            scene.remove();
            image.style.opacity = "";
            delete image.dataset.enCours;
            image.animate(
                [{ filter: "brightness(3)", transform: "scale(1.12)" },
                 { filter: "brightness(1)", transform: "scale(.97)", offset: .6 },
                 { filter: "none", transform: "none" }],
                { duration: 350 }
            );
        }, 1400);
    }

    // Lancer l'effet quand la photo apparaît à l'écran
    const visibilite = new IntersectionObserver(entrees => {
        entrees.forEach(entree => {
            if (!entree.isIntersecting) return;
            visibilite.unobserve(entree.target);
            const image = entree.target;
            // Laisser l'animation d'entrée de la carte se terminer avant de mesurer
            const lancer = () => setTimeout(() => reconstituer(image), 750);
            if (image.complete) lancer();
            else image.addEventListener("load", lancer, { once: true });
        });
    }, { threshold: 0.6 });

    function preparer() {
        document.querySelectorAll(CIBLES).forEach(image => {
            if (image.dataset.manga) return;
            image.dataset.manga = "1";
            visibilite.observe(image);
            image.addEventListener("click", () => reconstituer(image)); // toucher pour rejouer
        });
    }

    // Les produits arrivent après le chargement de la page : on surveille les ajouts
    new MutationObserver(preparer).observe(document.body, { childList: true, subtree: true });
    preparer();
})();
