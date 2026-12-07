/* MOODIES — interactions 3D légères, sans dépendance externe */
(() => {
    'use strict';

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouch = window.matchMedia('(hover: none)').matches;

    // Inclinaison 3D pilotée par le pointeur. Sur mobile, les cartes restent stables.
    function addTilt(element, options = {}) {
        if (!element || element.dataset.tiltReady === 'true' || prefersReducedMotion || isTouch) return;
        element.dataset.tiltReady = 'true';
        const max = options.max || 8;
        const scale = options.scale || 1.015;

        element.addEventListener('pointermove', (event) => {
            const rect = element.getBoundingClientRect();
            const x = (event.clientX - rect.left) / rect.width;
            const y = (event.clientY - rect.top) / rect.height;
            const rotateY = (x - 0.5) * max * 2;
            const rotateX = (0.5 - y) * max * 2;
            element.style.transform = `perspective(1100px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(${scale}, ${scale}, ${scale})`;
        });

        element.addEventListener('pointerleave', () => {
            element.style.transform = '';
        });
    }

    // Hero : mouvement plus ample et plus lent pour donner un effet de volume.
    const heroVisual = document.querySelector('.hero-image-wrapper');
    addTilt(heroVisual, { max: 10, scale: 1.012 });

    // Les produits sont chargés depuis MySQL : observer les cartes ajoutées après le chargement.
    const productContainer = document.querySelector('#liste-produits');
    function prepareProductCards(root = document) {
        root.querySelectorAll('#liste-produits .card').forEach((card) => addTilt(card, { max: 7, scale: 1.018 }));
    }
    prepareProductCards();
    if (productContainer) {
        const productObserver = new MutationObserver(() => prepareProductCards(productContainer));
        productObserver.observe(productContainer, { childList: true, subtree: true });
    }

    // Particules décoratives autour du visuel principal.
    const heroContainer = document.querySelector('.hero-image-container');
    if (heroContainer && !heroContainer.querySelector('.moodies-particles')) {
        const layer = document.createElement('div');
        layer.className = 'moodies-particles';
        layer.setAttribute('aria-hidden', 'true');
        for (let i = 0; i < 14; i++) {
            const particle = document.createElement('span');
            particle.className = 'moodies-particle';
            particle.style.setProperty('--particle-x', `${6 + Math.random() * 88}%`);
            particle.style.setProperty('--particle-y', `${5 + Math.random() * 88}%`);
            particle.style.setProperty('--particle-size', `${3 + Math.random() * 6}px`);
            particle.style.setProperty('--particle-duration', `${5 + Math.random() * 5}s`);
            particle.style.setProperty('--particle-delay', `${Math.random() * -8}s`);
            layer.appendChild(particle);
        }
        heroContainer.prepend(layer);
    }

    // Apparition progressive des contenus au défilement.
    const revealTargets = document.querySelectorAll(
        '.section-heading, #liste-produits, .verset-card, #contact .container, footer'
    );
    if ('IntersectionObserver' in window && !prefersReducedMotion) {
        const revealObserver = new IntersectionObserver((entries, observer) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('moodies-visible');
                    observer.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });
        revealTargets.forEach((element) => {
            element.classList.add('moodies-reveal');
            revealObserver.observe(element);
        });
    }
})();
