require("dotenv").config();
const db = require("./database");

(async () => {
    try {
        for (const t of ["commandes", "details_commandes", "produits"]) {
            const [r] = await db.promise().query("SHOW CREATE TABLE " + t);
            console.log("\n--- " + t + " ---\n" + r[0]["Create Table"]);
        }
    } catch (e) {
        console.error(e.message);
    } finally {
        db.end();
    }
})();
