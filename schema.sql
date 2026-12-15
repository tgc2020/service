-- Teknik Servis & Repair Center D1 Database Schema

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  department TEXT NOT NULL,
  branch TEXT NOT NULL DEFAULT 'Merkez',
  role TEXT NOT NULL DEFAULT 'Teknik Servis',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  takip_no INTEGER UNIQUE NOT NULL,
  kayit_tarihi TEXT NOT NULL,
  planlanan_teslim TEXT NOT NULL,
  teslim_tarihi TEXT DEFAULT '',
  unvan TEXT NOT NULL,
  yetkili TEXT NOT NULL,
  telefon TEXT NOT NULL,
  adres TEXT NOT NULL,
  kargo_firmasi TEXT NOT NULL DEFAULT 'Yurtiçi Kargo',
  kargo_takip_no TEXT NOT NULL DEFAULT '',
  grubu TEXT NOT NULL DEFAULT 'Bilgisayar',
  urun_adi TEXT NOT NULL,
  seri_no TEXT NOT NULL,
  aksesuarlar TEXT NOT NULL DEFAULT '',
  ariza_aciklama TEXT NOT NULL,
  teknik_rapor TEXT NOT NULL DEFAULT '',
  parca_ucreti REAL NOT NULL DEFAULT 0,
  iscilik_ucreti REAL NOT NULL DEFAULT 0,
  kdv_orani REAL NOT NULL DEFAULT 20,
  tutar REAL NOT NULL DEFAULT 0,
  odeme_durumu TEXT NOT NULL DEFAULT 'Ödenmedi',
  durum TEXT NOT NULL DEFAULT 'OFİS TAMİR',
  sube TEXT NOT NULL DEFAULT 'Merkez',
  atanan_personel TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ticket_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ticket_id INTEGER NOT NULL,
  takip_no INTEGER NOT NULL,
  user_name TEXT NOT NULL,
  action TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_tickets_takip_no ON tickets(takip_no);
CREATE INDEX IF NOT EXISTS idx_tickets_durum ON tickets(durum);
CREATE INDEX IF NOT EXISTS idx_tickets_kayit_tarihi ON tickets(kayit_tarihi);
CREATE INDEX IF NOT EXISTS idx_ticket_logs_ticket_id ON ticket_logs(ticket_id);
