
require("dotenv").config();
const mysql = require("mysql2");

const utiliserTiDB = process.env.DB_MODE === "cloud";

const options = utiliserTiDB
    ? {
        host: process.env.TIDB_HOST,
        user: process.env.TIDB_USER,
        password: process.env.TIDB_PASSWORD,
        database: process.env.TIDB_DATABASE,
        port: Number(process.env.TIDB_PORT),
        ssl: {
            minVersion: "TLSv1.2",
            rejectUnauthorized: true
        }
    }
    : {
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME,
        port: Number(process.env.DB_PORT)
    };

const connexion = mysql.createPool({
    ...options,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    connectTimeout: 20000
});

connexion.getConnection((erreur, connection) => {
    if (erreur) {
        console.error(
            "Erreur de connexion à la base de données :",
            erreur.code,
            erreur.message
        );
        return;
    }

    console.log(
        utiliserTiDB
            ? "Connexion à TiDB Cloud réussie !"
            : "Connexion à MySQL local réussie !"
    );

    connection.release();
});

module.exports = connexion;
