// Affiche les notifications Chrome de l'administration (ordinateur et Android).
// Un clic ramène sur le tableau de bord.
self.addEventListener("notificationclick", evenement => {
    evenement.notification.close();

    evenement.waitUntil((async () => {
        const onglets = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        const admin = onglets.find(onglet => new URL(onglet.url).pathname === "/admin");
        return admin ? admin.focus() : self.clients.openWindow("/admin");
    })());
});
