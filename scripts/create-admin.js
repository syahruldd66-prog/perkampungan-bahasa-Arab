require("dotenv").config();
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const username = process.env.ADMIN_USERNAME || process.argv[2];
const password = process.env.ADMIN_PASSWORD || process.argv[3];

if (!username || !password || password.length < 12) {
  console.error("Gunakan: ADMIN_USERNAME=admin ADMIN_PASSWORD='password-minimal-12-karakter' npm run create-admin");
  process.exit(1);
}
const dir = path.join(__dirname, "..", "data");
fs.mkdirSync(dir, { recursive: true });
const db = new Database(path.join(dir, "app.db"));
db.exec(`CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
 full_name TEXT NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','student')),
 group_name TEXT DEFAULT '', active INTEGER DEFAULT 1,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
)`);
const hash = bcrypt.hashSync(password, 12);
try {
  db.prepare("INSERT INTO users(username,full_name,password_hash,role) VALUES(?,?,?,'admin')")
    .run(username.trim(), "Administrator", hash);
  console.log("Admin berhasil dibuat. Simpan kredensial dengan aman.");
} catch (e) {
  console.error("Username admin sudah ada atau database bermasalah.");
  process.exit(1);
} finally { db.close(); }
