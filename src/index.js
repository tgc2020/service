// Cloudflare Worker Backend for Teknik Servis Management System (D1 + Static Assets)

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization"
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

async function sha256(text) {
  const encoder = new TextEncoder();
  const data = encoder.encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

function generateToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, "0")).join("");
}

let dbInitialized = false;

async function ensureDatabase(db) {
  if (dbInitialized) return;

  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      department TEXT NOT NULL,
      branch TEXT NOT NULL DEFAULT 'Merkez',
      role TEXT NOT NULL DEFAULT 'Teknik Servis',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS tickets (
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
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS ticket_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      takip_no INTEGER NOT NULL,
      user_name TEXT NOT NULL,
      action TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`),
    db.prepare(`CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )`)
  ]);

  // Seed default users if table is empty
  const userCount = await db.prepare("SELECT COUNT(*) as cnt FROM users").first();
  if (!userCount || userCount.cnt === 0) {
    const defaultPass = await sha256("1234");
    await db.batch([
      db.prepare("INSERT INTO users (username, password_hash, full_name, department, branch, role) VALUES (?, ?, ?, ?, ?, ?)")
        .bind("bilgisayar", defaultPass, "bilgisayar birimi", "bilgisayar", "Merkez", "Kargo birimi"),
      db.prepare("INSERT INTO users (username, password_hash, full_name, department, branch, role) VALUES (?, ?, ?, ?, ?, ?)")
        .bind("admin", defaultPass, "Sistem Yöneticisi", "yönetim", "Merkez", "Admin"),
      db.prepare("INSERT INTO users (username, password_hash, full_name, department, branch, role) VALUES (?, ?, ?, ?, ?, ?)")
        .bind("ikna1", defaultPass, "İkna Temsilcisi 1", "ikna", "Merkez", "İkna Birimi"),
      db.prepare("INSERT INTO users (username, password_hash, full_name, department, branch, role) VALUES (?, ?, ?, ?, ?, ?)")
        .bind("teknik1", defaultPass, "Baş Teknisyen", "teknik", "Merkez", "Teknik Servis")
    ]);
  }

  // Seed default settings if empty
  const settingsCount = await db.prepare("SELECT COUNT(*) as cnt FROM settings").first();
  if (!settingsCount || settingsCount.cnt === 0) {
    const defaultSettings = [
      ["company_name", "Elektrofoni Teknik Servis"],
      ["company_phone", "0850 300 00 00"],
      ["company_address", "Osmangazi / Bursa, Türkiye"],
      ["tax_office", "Osmangazi V.D."],
      ["tax_number", "1234567890"],
      ["default_kdv", "20"],
      ["branches", JSON.stringify(["Merkez", "İstanbul Şube", "Ankara Şube"])],
      ["kargo_companies", JSON.stringify(["Yurtiçi Kargo", "Aras Kargo", "MNG Kargo", "Sürat Kargo", "Elden Teslim"])]
    ];
    await db.batch(
      defaultSettings.map(([k, v]) => db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)").bind(k, v))
    );
  }

  // Seed sample tickets on very first run so table is immediately usable
  const ticketCount = await db.prepare("SELECT COUNT(*) as cnt FROM tickets").first();
  if (!ticketCount || ticketCount.cnt === 0) {
    const today = new Date().toISOString().slice(0, 10);
    const addDays = (d) => {
      const dt = new Date();
      dt.setDate(dt.getDate() + d);
      return dt.toISOString().slice(0, 10);
    };

    const samples = [
      [112206, today, addDays(3), "", "BİLAL KOLGAK", "BİLAL KOLGAK", "0532 410 22 11", "Sakarya, Akyazı", "Yurtiçi Kargo", "", "Bilgisayar", "MONSTER Tulpar T7", "5459678661", "Orijinal Şarj Adaptörü", "Cihaz açılıyor ancak görüntü gelmiyor, fan yüksek devirde çalışıyor.", "Anakart GPU besleme hattı kontrol ediliyor.", 0, 0, 20, 0, "Ödenmedi", "OFİS TAMİR", "Merkez", "Baş Teknisyen", "bilgisayar birimi"],
      [112163, addDays(-1), addDays(2), "", "EREN TÜZÜN", "EREN TÜZÜN", "0541 612 33 44", "İstanbul, Kadıköy", "Aras Kargo", "AR99812341", "Bilgisayar", "LENOVO IdeaPad Gaming 3", "PF3X99812", "Adaptör + Çanta", "Ekran menteşesi kırık ve klavye bazı tuşları basmıyor.", "Üst kasa ve menteşe seti değiştirildi, testler tamamlandı.", 11200, 3480, 20, 17616, "Kapıda Ödeme", "Kargo için hazır", "Merkez", "Baş Teknisyen", "bilgisayar birimi"],
      [112158, addDays(-1), addDays(2), "", "CEMRE DEMİRCİ", "CEMRE DEMİRCİ", "0505 789 45 12", "Ankara, Çankaya", "Yurtiçi Kargo", "", "Bilgisayar", "CASPER Excalibur G770", "EX77091823", "Şarj Cihazı", "Sıvı teması sonrası şarj almıyor.", "Anakart onarımı ve klavye değişimi için fiyat teklifi hazırlandı.", 3200, 1300, 20, 5400, "Ödenmedi", "İKNA BİRİMİ 3", "Merkez", "İkna Temsilcisi 1", "bilgisayar birimi"],
      [112146, addDays(-1), addDays(2), "", "ENGİN SAĞAT", "ENGİN SAĞAT", "0533 912 88 00", "İzmir, Bornova", "MNG Kargo", "", "Bilgisayar", "LENOVO Legion 5", "L59920184", "Adaptör", "Aşırı ısınma ve oyunlarda kapanma sorunu.", "Termal macun yenileme ve fan temizliği onaylandı, işlemde.", 650, 850, 20, 1800, "Havale/EFT", "ONAY ALINDI", "Merkez", "Baş Teknisyen", "bilgisayar birimi"],
      [112042, addDays(-4), addDays(2), "", "MELİHŞAH ÇAKIR", "MELİHŞAH ÇAKIR", "0554 332 19 87", "Bursa, Nilüfer", "Yurtiçi Kargo", "", "Bilgisayar", "EXCALIBUR G900", "5459470614", "Adaptör + Kutu", "SSD arızası ve işletim sistemi çökmesi.", "1TB NVMe SSD değişimi için müşteri onayı bekleniyor.", 2400, 600, 20, 3600, "Ödenmedi", "İKNA BİRİMİ 2", "Merkez", "İkna Temsilcisi 1", "bilgisayar birimi"],
      [112027, addDays(-4), addDays(-1), "", "ŞEBNEM KARAOĞLU", "ŞEBNEM KARAOĞLU", "0536 887 65 43", "Antalya, Muratpaşa", "Yurtiçi Kargo", "YK44510293", "Bilgisayar", "CASPER Nirvana S500", "5464404604", "Adaptör", "Batarya şişmesi ve ekran panel değişimi.", "Orijinal batarya ve IPS panel montajı yapıldı, kargoya hazır.", 8230, 3000, 20, 13476, "Kredi Kartı", "Kargo için hazır", "Merkez", "Baş Teknisyen", "bilgisayar birimi"]
    ];

    const stmt = db.prepare(`INSERT INTO tickets (
      takip_no, kayit_tarihi, planlanan_teslim, teslim_tarihi, unvan, yetkili, telefon, adres,
      kargo_firmasi, kargo_takip_no, grubu, urun_adi, seri_no, aksesuarlar, ariza_aciklama,
      teknik_rapor, parca_ucreti, iscilik_ucreti, kdv_orani, tutar, odeme_durumu, durum,
      sube, atanan_personel, created_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);

    await db.batch(samples.map((row) => stmt.bind(...row)));
  }

  dbInitialized = true;
}

async function getAuthUser(request, db) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return null;

  const session = await db.prepare(
    "SELECT s.token, s.expires_at, u.id, u.username, u.full_name, u.department, u.branch, u.role FROM sessions s JOIN users u ON s.user_id = u.id WHERE s.token = ? AND u.active = 1"
  ).bind(token).first();

  if (!session) return null;
  if (new Date(session.expires_at) < new Date()) {
    await db.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
    return null;
  }
  return session;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: JSON_HEADERS });
    }

    // Handle API routes
    if (path.startsWith("/api/")) {
      if (!env.DB) {
        return jsonResponse({
          ok: false,
          code: "D1_NOT_BOUND",
          error: "Cloudflare D1 database binding 'DB' is not configured yet."
        }, 503);
      }

      try {
        await ensureDatabase(env.DB);

        // 1. Health / Init check
        if (path === "/api/health" && method === "GET") {
          return jsonResponse({ ok: true, database: "Cloudflare D1", status: "connected" });
        }

        // 2. Login
        if (path === "/api/auth/login" && method === "POST") {
          const body = await request.json();
          const username = String(body.username || "").trim().toLowerCase();
          const password = String(body.password || "");
          if (!username || !password) {
            return jsonResponse({ ok: false, error: "Kullanıcı adı ve şifre gereklidir." }, 400);
          }

          const passHash = await sha256(password);
          const user = await env.DB.prepare(
            "SELECT id, username, full_name, department, branch, role FROM users WHERE LOWER(username) = ? AND password_hash = ? AND active = 1"
          ).bind(username, passHash).first();

          if (!user) {
            return jsonResponse({ ok: false, error: "Kullanıcı adı veya şifre hatalı." }, 401);
          }

          const token = generateToken();
          const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
          await env.DB.prepare("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)")
            .bind(token, user.id, expires).run();

          return jsonResponse({ ok: true, token, user });
        }

        // All subsequent endpoints require valid session
        const currentUser = await getAuthUser(request, env.DB);
        if (!currentUser) {
          return jsonResponse({ ok: false, code: "UNAUTHORIZED", error: "Oturum süresi doldu, lütfen tekrar giriş yapın." }, 401);
        }

        // 3. Current User
        if (path === "/api/auth/me" && method === "GET") {
          return jsonResponse({ ok: true, user: currentUser });
        }

        // 4. Logout
        if (path === "/api/auth/logout" && method === "POST") {
          await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(currentUser.token).run();
          return jsonResponse({ ok: true });
        }

        // 5. Change Password
        if (path === "/api/auth/change-password" && method === "POST") {
          const body = await request.json();
          const oldPass = String(body.old_password || "");
          const newPass = String(body.new_password || "");
          if (newPass.length < 4) {
            return jsonResponse({ ok: false, error: "Yeni şifre en az 4 karakter olmalıdır." }, 400);
          }
          const oldHash = await sha256(oldPass);
          const check = await env.DB.prepare("SELECT id FROM users WHERE id = ? AND password_hash = ?")
            .bind(currentUser.id, oldHash).first();
          if (!check) {
            return jsonResponse({ ok: false, error: "Mevcut şifre yanlış." }, 400);
          }
          const newHash = await sha256(newPass);
          await env.DB.prepare("UPDATE users SET password_hash = ? WHERE id = ?")
            .bind(newHash, currentUser.id).run();
          return jsonResponse({ ok: true });
        }

        // 6. List Tickets
        if (path === "/api/tickets" && method === "GET") {
          const { results } = await env.DB.prepare(
            "SELECT * FROM tickets ORDER BY takip_no DESC"
          ).all();
          return jsonResponse({ ok: true, tickets: results || [] });
        }

        // 7. Create Ticket
        if (path === "/api/tickets" && method === "POST") {
          const b = await request.json();
          const maxRow = await env.DB.prepare("SELECT MAX(takip_no) as max_no FROM tickets").first();
          const nextTakip = (maxRow && maxRow.max_no ? Number(maxRow.max_no) : 112200) + 1;

          const today = new Date().toISOString().slice(0, 10);
          const defaultDelivery = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);

          const parca = Number(b.parca_ucreti || 0);
          const iscilik = Number(b.iscilik_ucreti || 0);
          const kdv = Number(b.kdv_orani ?? 20);
          const calculatedTotal = Number(((parca + iscilik) * (1 + kdv / 100)).toFixed(2));
          const tutar = b.tutar !== undefined && b.tutar !== "" ? Number(b.tutar) : calculatedTotal;

          const insertRes = await env.DB.prepare(`INSERT INTO tickets (
            takip_no, kayit_tarihi, planlanan_teslim, teslim_tarihi, unvan, yetkili, telefon, adres,
            kargo_firmasi, kargo_takip_no, grubu, urun_adi, seri_no, aksesuarlar, ariza_aciklama,
            teknik_rapor, parca_ucreti, iscilik_ucreti, kdv_orani, tutar, odeme_durumu, durum,
            sube, atanan_personel, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
            .bind(
              nextTakip,
              b.kayit_tarihi || today,
              b.planlanan_teslim || defaultDelivery,
              b.teslim_tarihi || "",
              String(b.unvan || "").trim(),
              String(b.yetkili || b.unvan || "").trim(),
              String(b.telefon || "").trim(),
              String(b.adres || "").trim(),
              String(b.kargo_firmasi || "Yurtiçi Kargo"),
              String(b.kargo_takip_no || ""),
              String(b.grubu || "Bilgisayar"),
              String(b.urun_adi || "").trim(),
              String(b.seri_no || "").trim(),
              String(b.aksesuarlar || ""),
              String(b.ariza_aciklama || "").trim(),
              String(b.teknik_rapor || ""),
              parca,
              iscilik,
              kdv,
              tutar,
              String(b.odeme_durumu || "Ödenmedi"),
              String(b.durum || "OFİS TAMİR"),
              String(b.sube || currentUser.branch || "Merkez"),
              String(b.atanan_personel || currentUser.full_name),
              currentUser.full_name
            ).run();

          const ticketId = insertRes.meta?.last_row_id || 0;
          await env.DB.prepare(
            "INSERT INTO ticket_logs (ticket_id, takip_no, user_name, action, note) VALUES (?, ?, ?, ?, ?)"
          ).bind(ticketId, nextTakip, currentUser.full_name, "Yeni Servis Kaydı Oluşturuldu", `Durum: ${b.durum || "OFİS TAMİR"}`).run();

          const created = await env.DB.prepare("SELECT * FROM tickets WHERE takip_no = ?").bind(nextTakip).first();
          return jsonResponse({ ok: true, ticket: created }, 201);
        }

        // 8. Single Ticket Details + Audit Logs
        const ticketMatch = path.match(/^\/api\/tickets\/(\d+)$/);
        if (ticketMatch) {
          const ticketId = Number(ticketMatch[1]);

          if (method === "GET") {
            const ticket = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(ticketId).first();
            if (!ticket) return jsonResponse({ ok: false, error: "Kayıt bulunamadı." }, 404);
            const { results: logs } = await env.DB.prepare(
              "SELECT * FROM ticket_logs WHERE ticket_id = ? ORDER BY id DESC"
            ).bind(ticketId).all();
            return jsonResponse({ ok: true, ticket, logs: logs || [] });
          }

          if (method === "PUT") {
            const existing = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(ticketId).first();
            if (!existing) return jsonResponse({ ok: false, error: "Kayıt bulunamadı." }, 404);

            const b = await request.json();
            const parca = b.parca_ucreti !== undefined ? Number(b.parca_ucreti) : existing.parca_ucreti;
            const iscilik = b.iscilik_ucreti !== undefined ? Number(b.iscilik_ucreti) : existing.iscilik_ucreti;
            const kdv = b.kdv_orani !== undefined ? Number(b.kdv_orani) : existing.kdv_orani;
            const tutar = b.tutar !== undefined ? Number(b.tutar) : Number(((parca + iscilik) * (1 + kdv / 100)).toFixed(2));
            const newDurum = b.durum !== undefined ? String(b.durum) : existing.durum;
            const teslimTarihi = (newDurum === "TESLİM EDİLDİ" || newDurum === "KARGOYA TESLİM") && !existing.teslim_tarihi
              ? new Date().toISOString().slice(0, 10)
              : (b.teslim_tarihi !== undefined ? String(b.teslim_tarihi) : existing.teslim_tarihi);

            await env.DB.prepare(`UPDATE tickets SET
              kayit_tarihi = ?, planlanan_teslim = ?, teslim_tarihi = ?, unvan = ?, yetkili = ?,
              telefon = ?, adres = ?, kargo_firmasi = ?, kargo_takip_no = ?, grubu = ?,
              urun_adi = ?, seri_no = ?, aksesuarlar = ?, ariza_aciklama = ?, teknik_rapor = ?,
              parca_ucreti = ?, iscilik_ucreti = ?, kdv_orani = ?, tutar = ?, odeme_durumu = ?,
              durum = ?, sube = ?, atanan_personel = ?, updated_at = CURRENT_TIMESTAMP
              WHERE id = ?`)
              .bind(
                b.kayit_tarihi ?? existing.kayit_tarihi,
                b.planlanan_teslim ?? existing.planlanan_teslim,
                teslimTarihi,
                b.unvan ?? existing.unvan,
                b.yetkili ?? existing.yetkili,
                b.telefon ?? existing.telefon,
                b.adres ?? existing.adres,
                b.kargo_firmasi ?? existing.kargo_firmasi,
                b.kargo_takip_no ?? existing.kargo_takip_no,
                b.grubu ?? existing.grubu,
                b.urun_adi ?? existing.urun_adi,
                b.seri_no ?? existing.seri_no,
                b.aksesuarlar ?? existing.aksesuarlar,
                b.ariza_aciklama ?? existing.ariza_aciklama,
                b.teknik_rapor ?? existing.teknik_rapor,
                parca,
                iscilik,
                kdv,
                tutar,
                b.odeme_durumu ?? existing.odeme_durumu,
                newDurum,
                b.sube ?? existing.sube,
                b.atanan_personel ?? existing.atanan_personel,
                ticketId
              ).run();

            const changes = [];
            if (existing.durum !== newDurum) changes.push(`Durum: ${existing.durum} → ${newDurum}`);
            if (Number(existing.tutar) !== Number(tutar)) changes.push(`Tutar: ${existing.tutar} ₺ → ${tutar} ₺`);
            if ((b.kargo_takip_no ?? existing.kargo_takip_no) !== existing.kargo_takip_no) {
              changes.push(`Kargo Takip: ${b.kargo_takip_no}`);
            }
            if (b.log_note) changes.push(String(b.log_note));

            await env.DB.prepare(
              "INSERT INTO ticket_logs (ticket_id, takip_no, user_name, action, note) VALUES (?, ?, ?, ?, ?)"
            ).bind(
              ticketId,
              existing.takip_no,
              currentUser.full_name,
              changes.length ? "Kayıt Güncellendi" : "Detaylar Düzenlendi",
              changes.join(" | ")
            ).run();

            const updated = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(ticketId).first();
            return jsonResponse({ ok: true, ticket: updated });
          }

          if (method === "DELETE") {
            const existing = await env.DB.prepare("SELECT * FROM tickets WHERE id = ?").bind(ticketId).first();
            if (!existing) return jsonResponse({ ok: false, error: "Kayıt bulunamadı." }, 404);
            await env.DB.batch([
              env.DB.prepare("DELETE FROM ticket_logs WHERE ticket_id = ?").bind(ticketId),
              env.DB.prepare("DELETE FROM tickets WHERE id = ?").bind(ticketId)
            ]);
            return jsonResponse({ ok: true });
          }
        }

        // 9. Users Management (Ayarlar)
        if (path === "/api/users" && method === "GET") {
          const { results } = await env.DB.prepare(
            "SELECT id, username, full_name, department, branch, role, active, created_at FROM users ORDER BY id ASC"
          ).all();
          return jsonResponse({ ok: true, users: results || [] });
        }

        if (path === "/api/users" && method === "POST") {
          const b = await request.json();
          const username = String(b.username || "").trim().toLowerCase();
          const password = String(b.password || "1234");
          if (!username || !b.full_name) {
            return jsonResponse({ ok: false, error: "Kullanıcı adı ve ad soyad zorunludur." }, 400);
          }
          const passHash = await sha256(password);
          await env.DB.prepare(
            "INSERT INTO users (username, password_hash, full_name, department, branch, role) VALUES (?, ?, ?, ?, ?, ?)"
          ).bind(
            username,
            passHash,
            String(b.full_name).trim(),
            String(b.department || "teknik").trim(),
            String(b.branch || "Merkez").trim(),
            String(b.role || "Teknik Servis").trim()
          ).run();
          return jsonResponse({ ok: true }, 201);
        }

        const userMatch = path.match(/^\/api\/users\/(\d+)$/);
        if (userMatch && method === "DELETE") {
          const uid = Number(userMatch[1]);
          if (uid === currentUser.id) {
            return jsonResponse({ ok: false, error: "Aktif kullanıcı silinemez." }, 400);
          }
          await env.DB.prepare("DELETE FROM users WHERE id = ?").bind(uid).run();
          return jsonResponse({ ok: true });
        }

        // 10. Settings Management
        if (path === "/api/settings" && method === "GET") {
          const { results } = await env.DB.prepare("SELECT key, value FROM settings").all();
          const map = {};
          for (const row of results || []) map[row.key] = row.value;
          return jsonResponse({ ok: true, settings: map });
        }

        if (path === "/api/settings" && method === "POST") {
          const b = await request.json();
          const entries = Object.entries(b || {});
          if (entries.length > 0) {
            await db.batch(
              entries.map(([k, v]) =>
                env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
                  .bind(String(k), typeof v === "string" ? v : JSON.stringify(v))
              )
            );
          }
          return jsonResponse({ ok: true });
        }

        return jsonResponse({ ok: false, error: "Endpoint bulunamadı." }, 404);
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message || "Sunucu hatası" }, 500);
      }
    }

    // Serve static frontend files from ./public
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Frontend assets not bound.", { status: 404 });
  }
};
