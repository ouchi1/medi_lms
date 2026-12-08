const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USERNAME || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_DATABASE || 'medi_lms_db_test',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
});

async function query(sql, params = []) {
    const trimmed = sql.trim();
    const isInsert = /^insert\s+into\s+/i.test(trimmed);
    const [result] = await pool.query(trimmed, params);

    if (isInsert) {
        return [
            [],
            {
                rowCount: result.affectedRows,
                affectedRows: result.affectedRows,
                insertId: result.insertId
            }
        ];
    }

    return [
        Array.isArray(result) ? result : [],
        {
            rowCount: result.affectedRows ?? (Array.isArray(result) ? result.length : 0),
            affectedRows: result.affectedRows ?? 0,
            insertId: result.insertId
        }
    ];
}

module.exports = {
    query,
    pool
};