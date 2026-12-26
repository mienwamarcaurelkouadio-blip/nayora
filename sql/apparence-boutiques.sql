-- A executer UNE fois dans TiDB Cloud (SQL Editor), sur la base du site.
-- Ne modifie aucune table existante.
CREATE TABLE IF NOT EXISTS apparence_boutiques (
    boutique_id INT NOT NULL,
    couleur_principale CHAR(7) NOT NULL,
    couleur_fond CHAR(7) NOT NULL,
    style VARCHAR(20) NOT NULL,
    PRIMARY KEY (boutique_id)
);
