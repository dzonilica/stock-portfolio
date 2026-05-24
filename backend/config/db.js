const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '..', 'data.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS portfolios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    cash_balance REAL DEFAULT 10000.00,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS positions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    avg_buy_price REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, symbol)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    symbol TEXT NOT NULL,
    type TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    price REAL NOT NULL,
    total REAL NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

console.log('SQLite baza spremna:', dbPath);

function translateSql(sql) {
  return sql
    .replace(/\$(\d+)/g, '?')
    .replace(/\bNOW\(\)/gi, "datetime('now')");
}

function query(sql, params = []) {
  try {
    const sqliteSql = translateSql(sql);
    const stmt = db.prepare(sqliteSql);
    const isSelect = /^\s*SELECT/i.test(sql);
    const hasReturning = /\bRETURNING\b/i.test(sql);

    if (isSelect || hasReturning) {
      const rows = stmt.all(...params);
      return Promise.resolve({ rows, rowCount: rows.length });
    }

    const info = stmt.run(...params);
    return Promise.resolve({ rows: [], rowCount: info.changes });
  } catch (err) {
    return Promise.reject(err);
  }
}

module.exports = { query };
