const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : false
});

function convertPlaceholders(sql, params = []) {
    let index = 0;
    const text = sql.replace(/\?/g, () => {
        index += 1;
        return `$${index}`;
    });
    return { text, values: params };
}

async function query(sql, params = []) {
    const { text, values } = convertPlaceholders(sql, params);
    const trimmed = text.trim();

    const isInsert = /^insert\s+into\s+/i.test(trimmed) && !/\breturning\b/i.test(trimmed);
    const finalSql = isInsert ? `${trimmed} RETURNING id` : trimmed;

    const result = await pool.query(finalSql, values);
    const meta = {
        rowCount: result.rowCount,
        affectedRows: result.rowCount,
        insertId: result.rows && result.rows[0] ? result.rows[0].id : undefined
    };

    return [result.rows, meta];
}

module.exports = {
    query,
    pool
};