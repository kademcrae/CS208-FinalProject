const mysql = require('mysql2/promise');

let pool;

function createDbConnection() {
  pool ??= mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'downtown_donuts',
    timezone: 'Z',
    connectTimeout: 4000,
    connectionLimit: 5,
    queueLimit: 20
  });
  return pool;
}

async function closeDbConnection() {
  if (pool) await pool.end();
}

module.exports = { createDbConnection, closeDbConnection };
