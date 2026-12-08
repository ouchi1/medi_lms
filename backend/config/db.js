const { Pool } = require('pg');
const mysql = require('mysql2/promise');
require('dotenv').config();

const usePostgres = Boolean(process.env.DATABASE_URL);

const pgPool = usePostgres
    ? new Pool({
          connectionString: process.env.DATABASE_URL,
          ssl: { rejectUnauthorized: false }
      })
    : null;

const mysqlPool = !usePostgres
    ? mysql.createPool({
          host: process.env.DB_HOST || 'localhost',
          port: Number(process.env.DB_PORT || 3306),
          user: process.env.DB_USERNAME || 'root',
          password: process.env.DB_PASSWORD || '',
          database: process.env.DB_DATABASE || 'medi_lms_db_test',
          waitForConnections: true,
          connectionLimit: 10,
          queueLimit: 0
      })
    : null;

function convertQuestionMarksToDollar(sql) {
    let index = 0;
    return sql.replace(/\?/g, () => `$${++index}`);
}

async function query(sql, params = []) {
    const trimmed = sql.trim();

    if (usePostgres) {
        const pgSql = convertQuestionMarksToDollar(trimmed);
        const isInsert = /^insert\s+into\s+/i.test(trimmed);
        const result = await pgPool.query(pgSql, params);

        if (isInsert) {
            return [
                result.rows || [],
                {
                    rowCount: result.rowCount ?? 0,
                    affectedRows: result.rowCount ?? 0,
                    insertId: result.rows?.[0]?.id ?? null
                }
            ];
        }

        return [
            result.rows || [],
            {
                rowCount: result.rowCount ?? (result.rows ? result.rows.length : 0),
                affectedRows: result.rowCount ?? 0,
                insertId: result.rows?.[0]?.id ?? null
            }
        ];
    }

    const isInsert = /^insert\s+into\s+/i.test(trimmed);
    const [result] = await mysqlPool.query(trimmed, params);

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
    pool: usePostgres ? pgPool : mysqlPool
};
