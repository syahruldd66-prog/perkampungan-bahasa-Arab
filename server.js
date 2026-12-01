require("dotenv").config();
const express = require("express");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });
const db = new Database(path.join(dataDir, "app.db"));
db.pragma("journal_mode = WAL");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE NOT NULL,
 full_name TEXT NOT NULL, password_hash TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('admin','student')),
 group_name TEXT DEFAULT '', active INTEGER DEFAULT 1,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS activities (
 id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
 type TEXT NOT NULL, title TEXT NOT NULL, score REAL,
 detail TEXT DEFAULT '', created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS vocabulary (
 id INTEGER PRIMARY KEY AUTOINCREMENT, arabic TEXT NOT NULL,
 latin TEXT NOT NULL, meaning TEXT NOT NULL, example TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS lessons (
 id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL,
 level TEXT NOT NULL, description TEXT NOT NULL, content TEXT NOT NULL
);
`);

if (db.prepare("SELECT COUNT(*) n FROM vocabulary").get().n === 0) {
  const insert = db.prepare("INSERT INTO vocabulary(arabic,latin,meaning,example) VALUES(?,?,?,?)");
  [
    ["السَّلَامُ عَلَيْكُمْ","As-salāmu 'alaikum","Semoga keselamatan tercurah kepadamu","السَّلَامُ عَلَيْكُمْ يَا أُسْتَاذُ"],
    ["صَبَاحُ الْخَيْرِ","Shabāhul-khair","Selamat pagi","صَبَاحُ الْخَيْرِ يَا صَدِيقِي"],
    ["شُكْرًا","Syukran","Terima kasih","شُكْرًا عَلَى مُسَاعَدَتِكَ"],
    ["عَفْوًا","'Afwan","Sama-sama / maaf","عَفْوًا يَا أَخِي"],
    ["مَدْرَسَةٌ","Madrasah","Sekolah","هَذِهِ مَدْرَسَةٌ كَبِيرَةٌ"],
    ["كِتَابٌ","Kitābun","Buku","هَذَا كِتَابٌ جَدِيدٌ"],
    ["قَلَمٌ","Qalamun","Pulpen","عِنْدِي قَلَمٌ"],
    ["مُعَلِّمٌ","Mu'allimun","Guru laki-laki","الْمُعَلِّمُ فِي الْفَصْلِ"],
    ["طَالِبٌ","Thālibun","Siswa laki-laki","أَنَا طَالِبٌ"],
    ["مَاءٌ","Mā'un","Air","أُرِيدُ مَاءً"],
    ["بَيْتٌ","Baitun","Rumah","بَيْتِي قَرِيبٌ"],
    ["صَدِيقٌ","Shadīqun","Teman","هَذَا صَدِيقِي"]
  ].forEach(x => insert.run(...x));
}
if (db.prepare("SELECT COUNT(*) n FROM lessons").get().n === 0) {
  const insert = db.prepare("INSERT INTO lessons(title,level,description,content) VALUES(?,?,?,?)");
  [
    ["Salam dan perkenalan","Pemula","Ungkapan dasar untuk menyapa dan memperkenalkan diri.","Pelajari: السَّلَامُ عَلَيْكُمْ (Assalamu'alaikum), اِسْمِي ... (Nama saya ...), أَنَا مِنْ ... (Saya dari ...). Contoh: السَّلَامُ عَلَيْكُمْ، اِسْمِي أَحْمَدُ."],
    ["Kata ganti (Dhamir)","Dasar","Mengenal kata ganti orang dalam Bahasa Arab.","أَنَا = saya, أَنْتَ = kamu laki-laki, أَنْتِ = kamu perempuan, هُوَ = dia laki-laki, هِيَ = dia perempuan, نَحْنُ = kami/kita."],
    ["Benda di sekolah","Pemula","Nama benda yang sering dijumpai di kelas.","كِتَابٌ = buku, قَلَمٌ = pulpen, سَبُّورَةٌ = papan tulis, كُرْسِيٌّ = kursi, فَصْلٌ = kelas."],
    ["Fi'il sederhana","Menengah","Mengenal kata kerja yang sering digunakan.","كَتَبَ = telah menulis, قَرَأَ = telah membaca, ذَهَبَ = telah pergi, جَلَسَ = telah duduk."]
  ].forEach(x => insert.run(...x));
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "30kb" }));
app.use(express.urlencoded({ extended: false }));
app.use(session({
  store: new SQLiteStore({ db: "sessions.db", dir: dataDir }),
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));
app.use("/api/", rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: true, legacyHeaders: false }));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 12, message: { error: "Terlalu banyak percobaan. Coba lagi nanti." } });
const safeUser = u => ({ id: u.id, username: u.username, fullName: u.full_name, role: u.role, groupName: u.group_name || "" });
function requireAuth(req,res,next) {
  if (!req.session.user) return res.status(401).json({ error: "Silakan login terlebih dahulu." });
  const user = db.prepare("SELECT * FROM users WHERE id=? AND active=1").get(req.session.user.id);
  if (!user) { req.session.destroy(()=>{}); return res.status(401).json({error:"Akun tidak aktif."}); }
  req.user = user; next();
}
function requireAdmin(req,res,next) {
  if (req.user.role !== "admin") return res.status(403).json({error:"Akses khusus admin."});
  next();
}
app.post("/api/login", loginLimiter, (req,res) => {
  const { username, password } = req.body || {};
  if (typeof username !== "string" || typeof password !== "string") return res.status(400).json({error:"Isi username dan password."});
  const user = db.prepare("SELECT * FROM users WHERE username=? AND active=1").get(username.trim());
  if (!user || !bcrypt.compareSync(password, user.password_hash)) return res.status(401).json({error:"Username atau password salah."});
  req.session.regenerate(err => {
    if (err) return res.status(500).json({error:"Gagal membuat sesi."});
    req.session.user = { id:user.id };
    res.json({ user:safeUser(user) });
  });
});
app.post("/api/logout", requireAuth, (req,res) => req.session.destroy(()=>res.json({ok:true})));
app.get("/api/me", requireAuth, (req,res)=>res.json({user:safeUser(req.user)}));

app.get("/api/lessons", requireAuth, (req,res)=>res.json(db.prepare("SELECT id,title,level,description,content FROM lessons ORDER BY id").all()));
app.get("/api/vocabulary", requireAuth, (req,res)=>res.json(db.prepare("SELECT * FROM vocabulary ORDER BY id").all()));

app.post("/api/activity", requireAuth, (req,res) => {
  const { type, title, score, detail } = req.body || {};
  if (!["quiz","lesson","vocabulary","practice"].includes(type) || typeof title !== "string" || title.length > 120)
    return res.status(400).json({error:"Aktivitas tidak valid."});
  const numericScore = score === undefined || score === null ? null : Number(score);
  if (numericScore !== null && (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > 100))
    return res.status(400).json({error:"Nilai harus 0–100."});
  db.prepare("INSERT INTO activities(user_id,type,title,score,detail) VALUES(?,?,?,?,?)")
    .run(req.user.id,type,title,numericScore,String(detail || "").slice(0,500));
  res.json({ok:true});
});
app.get("/api/my-progress", requireAuth, (req,res) => {
  const summary = db.prepare(`SELECT COUNT(*) total, AVG(score) avgScore,
    SUM(CASE WHEN type='lesson' THEN 1 ELSE 0 END) lessons,
    SUM(CASE WHEN type='quiz' THEN 1 ELSE 0 END) quizzes
    FROM activities WHERE user_id=?`).get(req.user.id);
  const recent = db.prepare("SELECT type,title,score,created_at FROM activities WHERE user_id=? ORDER BY id DESC LIMIT 12").all(req.user.id);
  res.json({summary,recent});
});

app.get("/api/admin/overview", requireAuth, requireAdmin, (req,res) => {
  const totals = db.prepare(`SELECT COUNT(*) total,
    SUM(CASE WHEN active=1 THEN 1 ELSE 0 END) active,
    (SELECT ROUND(AVG(score),1) FROM activities WHERE score IS NOT NULL) avgScore
    FROM users WHERE role='student'`).get();
  const students = db.prepare(`SELECT u.id,u.username,u.full_name,u.group_name,u.active,
    COUNT(a.id) activities, ROUND(AVG(a.score),1) avg_score,
    SUM(CASE WHEN a.type='lesson' THEN 1 ELSE 0 END) lessons,
    SUM(CASE WHEN a.type='quiz' THEN 1 ELSE 0 END) quizzes,
    MAX(a.created_at) last_active
    FROM users u LEFT JOIN activities a ON a.user_id=u.id
    WHERE u.role='student' GROUP BY u.id ORDER BY u.full_name`).all();
  res.json({totals,students});
});
app.get("/api/admin/students/:id", requireAuth, requireAdmin, (req,res) => {
  const student = db.prepare("SELECT id,username,full_name,group_name,active,created_at FROM users WHERE id=? AND role='student'").get(Number(req.params.id));
  if (!student) return res.status(404).json({error:"Peserta tidak ditemukan."});
  const activities = db.prepare("SELECT type,title,score,detail,created_at FROM activities WHERE user_id=? ORDER BY id DESC LIMIT 100").all(student.id);
  res.json({student,activities});
});
app.post("/api/admin/students", requireAuth, requireAdmin, (req,res) => {
  const { username, fullName, password, groupName } = req.body || {};
  if (![username,fullName,password].every(x=>typeof x==="string") || username.trim().length<3 || fullName.trim().length<2 || password.length<10)
    return res.status(400).json({error:"Nama dan username wajib diisi. Password minimal 10 karakter."});
  try {
    const hash = bcrypt.hashSync(password,12);
    const info = db.prepare("INSERT INTO users(username,full_name,password_hash,role,group_name) VALUES(?,?,?,'student',?)")
      .run(username.trim(),fullName.trim(),hash,String(groupName||"").trim().slice(0,60));
    res.status(201).json({ok:true,id:info.lastInsertRowid});
  } catch(e) { res.status(409).json({error:"Username sudah digunakan."}); }
});
app.patch("/api/admin/students/:id", requireAuth, requireAdmin, (req,res) => {
  const { active, groupName } = req.body || {};
  const student = db.prepare("SELECT id FROM users WHERE id=? AND role='student'").get(Number(req.params.id));
  if (!student) return res.status(404).json({error:"Peserta tidak ditemukan."});
  if (typeof active === "boolean") db.prepare("UPDATE users SET active=? WHERE id=?").run(active?1:0,student.id);
  if (typeof groupName === "string") db.prepare("UPDATE users SET group_name=? WHERE id=?").run(groupName.slice(0,60),student.id);
  res.json({ok:true});
});

app.post("/api/ai", requireAuth, async (req,res) => {
  const question = String(req.body?.question || "").trim();
  if (!question || question.length > 1200) return res.status(400).json({error:"Pertanyaan harus diisi (maksimal 1.200 karakter)."});
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({error:"AI belum diaktifkan. Admin perlu memasang OPENAI_API_KEY pada konfigurasi server."});
  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method:"POST",
      headers:{"Content-Type":"application/json","Authorization":`Bearer ${process.env.OPENAI_API_KEY}`},
      body:JSON.stringify({
        model:process.env.OPENAI_MODEL || "gpt-6.2-astra",
        instructions:"Kamu adalah Ustadz AI, guru Bahasa Arab yang sabar untuk peserta Perkampungan Bahasa Arab SMKN 1 Wajo. Jawab dalam Bahasa Indonesia yang mudah dipahami. Ajarkan Bahasa Arab bertahap, sertakan tulisan Arab berharakat, transliterasi latin, arti, dan contoh jika relevan. Koreksi dengan sopan. Jangan mengarang kaidah; jika ada perbedaan pendapat, jelaskan singkat.",
        input:question,
        max_output_tokens:700
      })
    });
    const data = await response.json();
    if (!response.ok) return res.status(502).json({error:"Layanan AI belum dapat menjawab. Periksa konfigurasi API."});
    const answer = data.output?.flatMap(item=>item.content||[]).filter(c=>c.type==="output_text").map(c=>c.text).join("\n") || "Maaf, jawaban belum tersedia.";
    res.json({answer});
  } catch(e) { res.status(502).json({error:"Tidak dapat menghubungi layanan AI saat ini."}); }
});

app.get("*",(req,res)=>res.sendFile(path.join(__dirname,"public","index.html")));
app.listen(PORT,()=>console.log(`Perkampungan Bahasa Arab berjalan di http://localhost:${PORT}`));
