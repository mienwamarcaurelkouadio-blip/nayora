// Numéros des commandes passées depuis cet appareil, pour le client qui les oublie.
// On garde seulement le numéro et la date : pour voir une commande, le client
// doit toujours saisir son téléphone.
const CLE_MES_COMMANDES = "mes_commandes";

function lireMesCommandes() {
    try {
        const liste = JSON.parse(localStorage.getItem(CLE_MES_COMMANDES));
        return Array.isArray(liste) ? liste : [];
    } catch {
        return []; // stockage bloqué ou illisible
    }
}

function memoriserCommande(id, date = new Date()) {
    const autres = lireMesCommandes().filter(commande => commande.id !== Number(id));
    const liste = [{ id: Number(id), date }, ...autres].slice(0, 20);

    try {
        localStorage.setItem(CLE_MES_COMMANDES, JSON.stringify(liste));
    } catch (erreur) {
        console.error("Numéro de commande non mémorisé :", erreur);
    }
}
