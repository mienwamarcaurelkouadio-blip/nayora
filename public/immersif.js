// Introduction immersive pilotée par le défilement : particules 3D et cartes en verre.
// MODE TEST : ?effet=immersif à la fin de l'adresse de l'accueil.
(() => {
    if (new URLSearchParams(location.search).get("effet") !== "immersif") return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const NOMBRE = innerWidth < 700 ? 1600 : 3200;
    const hasard = max => (Math.random() - 0.5) * 2 * max;
    const limiter = v => Math.min(1, Math.max(0, v));
    const doux = v => v * v * (3 - 2 * v);

    // ---------- Décor ----------
    const section = document.createElement("section");
    section.style.cssText = "height:500vh;position:relative";
    const scene = document.createElement("div");
    scene.style.cssText = "position:sticky;top:0;height:100vh;overflow:hidden;perspective:900px";
    const toile = document.createElement("canvas");
    // La toile est fixée derrière TOUTE la page
    toile.style.cssText = "position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:-1;pointer-events:none";

    // Thème sombre et blocs en verre pour le reste de la page
    const theme = document.createElement("style");
    theme.textContent = `
        html { background: #07060d; }
        body { background: transparent !important; color: #f4f1fa !important; }
        .hero, #recherche, #boutiques { background: transparent !important; }
        .navbar { background: #07060dcc !important; border-color: #ffffff22 !important; }
        .navbar-brand { color: #c9a7ff !important; }
        .navbar .btn-outline-dark { color: #fff; border-color: #ffffff77; }
        h1, h2, #boutiques h2 { color: #fff !important; }
        h1 span, .hero-statistiques strong { color: #c9a7ff !important; }
        .hero p, .hero-statistiques small, #boutiques .text-muted, #message-recherche { color: #d5cfe3 !important; }
        .boutique-card, .boutique-content, .hero-image-container {
            background: #ffffff14 !important; border-color: #ffffff33 !important;
        }
        .boutique-card { backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
        .boutique-content h3, .boutique-content h4, .boutique-content strong { color: #fff !important; }
        .boutique-content p, .boutique-content small { color: #d5cfe3 !important; }
        footer { background: #17102399 !important; }
    `;
    document.head.append(theme);
    const legende = document.createElement("p");
    legende.style.cssText = "position:absolute;bottom:30px;width:100%;text-align:center;color:#fff;font-weight:700;letter-spacing:3px;margin:0";
    scene.append(legende);
    document.body.prepend(toile);
    section.append(scene);
    document.querySelector(".hero").before(section);
    const ctx = toile.getContext("2d");

    let L, H, taille;
    function redimensionner() {
        const densite = Math.min(devicePixelRatio || 1, 1.5);
        L = innerWidth;
        H = innerHeight;
        toile.width = L * densite;
        toile.height = H * densite;
        ctx.setTransform(densite, 0, 0, densite, 0, 0);
        taille = Math.min(L, H) * 0.38;
    }
    addEventListener("resize", redimensionner);
    redimensionner();

    // ---------- Les formes que prennent les particules ----------
    // Sculpture : un anneau, deux ailes et un ruban croisé
    function sculpture(i) {
        const t = Math.random() * Math.PI * 2;
        const part = i % 4;
        if (part === 0) return [Math.cos(t) * .22 + hasard(.015), Math.sin(t) * .22 + hasard(.015), hasard(.05)];
        if (part === 1) { // ruban en forme de boucle
            const u = Math.random() * 2 - 1;
            return [Math.sin(u * 3) * u * .5 + hasard(.02), u * .9 + .15, Math.cos(u * 3) * .2];
        }
        const cote = part === 2 ? -1 : 1;
        const plume = Math.floor(Math.random() * 9);
        const d = Math.random();
        const a = -1.35 + plume * .2;
        return [cote * (.2 + d * Math.cos(a) * .75), -.15 + d * Math.sin(a) * .75 - d * d * .3, hasard(.03) + d * .25];
    }

    function nuage() {
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(hasard(1));
        const r = .4 + Math.random() * 1.4;
        return [r * Math.sin(b) * Math.cos(a) * 1.3, r * Math.cos(b) * .8, r * Math.sin(b) * Math.sin(a)];
    }

    // Le mot NAYORA : on le dessine en mémoire puis on garde les pixels remplis
    function mot() {
        const c = document.createElement("canvas");
        c.width = 600; c.height = 160;
        const g = c.getContext("2d");
        g.font = "900 130px Arial";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("NAYORA", 300, 85, 580);
        const pixels = g.getImageData(0, 0, 600, 160).data;
        const points = [];
        for (let y = 0; y < 160; y += 3) {
            for (let x = 0; x < 600; x += 3) {
                if (pixels[(y * 600 + x) * 4 + 3] > 128) points.push([x, y]);
            }
        }
        const largeur = Math.min(L * .9, 900) / taille;
        return () => {
            const [x, y] = points[Math.floor(Math.random() * points.length)];
            return [(x - 300) / 600 * largeur, (y - 80) / 600 * largeur, hasard(.04)];
        };
    }

    function colonne() {
        const y = hasard(1.6);
        const a = y * 6 + hasard(.6);
        const r = .12 + Math.abs(hasard(.2));
        return [Math.cos(a) * r, y, Math.sin(a) * r];
    }

    const lettre = mot();
    const couleurs = ["#ffffff", "#b388ff", "#ff5fc8", "#4fd8ff", "#ffd27a"];
    const particules = Array.from({ length: NOMBRE }, (_, i) => ({
        formes: [sculpture(i), nuage(), lettre(), colonne(), sculpture(i)],
        couleur: couleurs[i % couleurs.length]
    }));

    // ---------- Cartes en verre des boutiques ----------
    const cartes = [];
    fetch("/api/boutiques")
        .then(r => r.ok ? r.json() : [])
        .then(boutiques => boutiques.slice(0, 8).forEach(b => {
            const carte = document.createElement("a");
            carte.href = Number(b.id) === 2 ? "moodies.html?id=2" : `boutique.html?id=${encodeURIComponent(b.id)}`;
            carte.textContent = b.nom;
            carte.style.cssText = `position:absolute;left:50%;top:50%;width:min(62vw,280px);height:180px;
                display:flex;align-items:center;justify-content:center;text-align:center;padding:16px;
                color:#fff;font-size:22px;font-weight:800;text-decoration:none;border-radius:18px;
                border:1px solid #fff6;background:linear-gradient(135deg,#ffffff33,#7b3fe433);
                backdrop-filter:blur(9px);-webkit-backdrop-filter:blur(9px);
                box-shadow:0 0 40px #b388ff55;opacity:0;pointer-events:none`;
            scene.append(carte);
            cartes.push(carte);
        }))
        .catch(console.error);

    // ---------- Animation ----------
    const legendes = ["FAITES DÉFILER", "UN UNIVERS DE BOUTIQUES", "BIENVENUE SUR NAYORA", "CHOISISSEZ VOTRE BOUTIQUE", "ACHETEZ. SOURIEZ. RECOMMENCEZ."];
    let avance = 0, sourisX = 0;
    addEventListener("pointermove", e => sourisX = e.clientX / innerWidth - .5);

    function dessiner(temps) {
        const cadre = section.getBoundingClientRect();
        const cible = limiter(-cadre.top / (cadre.height - H));
        avance += (cible - avance) * .08; // mouvement fluide

        const etape = avance * 4;
        // Après l'introduction, les particules continuent de se transformer
        const suite = Math.max(0, -cadre.bottom + H);
        const n = Math.min(3, Math.floor(etape));
        const m = suite > 0
            ? (Math.cos(suite / 500) + 1) / 2
            : doux(limiter((etape - n - .1) / .8));
        const texte = legendes[Math.round(etape)];
        if (legende.textContent !== texte) legende.textContent = texte;

        ctx.globalCompositeOperation = "source-over";
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(7,6,13,.35)"; // voile : laisse des traînées
        ctx.fillRect(0, 0, L, H);
        ctx.globalCompositeOperation = "lighter"; // les lumières s'additionnent

        // Fumées colorées autour de l'explosion et des cartes
        const fumee = Math.max(limiter(1 - Math.abs(etape - 1)), limiter(1 - Math.abs(etape - 3)) * .7);
        if (fumee > 0) {
            ["123,63,228", "255,60,180", "40,190,255"].forEach((teinte, i) => {
                const a = temps / 1800 + i * 2.1;
                const x = L / 2 + Math.cos(a) * taille * .7;
                const y = H / 2 + Math.sin(a * 1.3) * taille * .6;
                const halo = ctx.createRadialGradient(x, y, 0, x, y, taille * 1.1);
                halo.addColorStop(0, `rgba(${teinte},${.16 * fumee})`);
                halo.addColorStop(1, `rgba(${teinte},0)`);
                ctx.fillStyle = halo;
                ctx.fillRect(0, 0, L, H);
            });
        }

        // Le mot NAYORA reste de face pour être lisible
        const face = 1 - limiter(1 - Math.abs(etape - 2) * 1.2);
        const angle = (Math.sin(temps / 2500) * .5 + sourisX) * face;
        const cos = Math.cos(angle), sin = Math.sin(angle);

        particules.forEach((p, i) => {
            const a = p.formes[n], b = p.formes[n + 1];
            const x = a[0] + (b[0] - a[0]) * m;
            const y = a[1] + (b[1] - a[1]) * m + Math.sin(temps / 700 + i) * .006;
            const z = a[2] + (b[2] - a[2]) * m;
            const rx = x * cos - z * sin;
            const rz = x * sin + z * cos;
            const echelle = 3 / (3 + rz);
            const d = Math.max(.6, 1.9 * echelle);
            ctx.fillStyle = p.couleur;
            // Plus discret derrière le contenu, pour que le texte reste lisible
            ctx.globalAlpha = limiter(echelle - .35) * (1 - .55 * limiter(suite / H));
            ctx.fillRect(L / 2 + rx * taille * echelle, H / 2 + y * taille * echelle, d, d);
        });
        ctx.globalAlpha = 1;

        // Carrousel 3D des boutiques, pendant la quatrième étape
        const presence = limiter(1 - Math.abs(etape - 3) * 1.4) * 1.3;
        const tour = (etape - 3) * 2.6;
        cartes.forEach((carte, i) => {
            const a = tour + i / cartes.length * Math.PI * 2;
            const devant = Math.cos(a);
            const x = Math.sin(a) * Math.min(L * .38, 460);
            const y = (i - (cartes.length - 1) / 2) * 22 - (etape - 3) * 180;
            carte.style.transform =
                `translate(-50%,-50%) translate3d(${x}px,${y}px,${(devant - 1) * 260}px) rotateY(${-Math.sin(a) * 40}deg)`;
            carte.style.opacity = limiter(presence) * (.35 + .65 * limiter((devant + 1) / 2));
            carte.style.zIndex = Math.round(devant * 100) + 100;
            carte.style.pointerEvents = presence > .5 && devant > .5 ? "auto" : "none";
        });
        legende.style.zIndex = 300;

        requestAnimationFrame(dessiner); // en pause tout seul si l'onglet est caché
    }

    requestAnimationFrame(dessiner);
})();
