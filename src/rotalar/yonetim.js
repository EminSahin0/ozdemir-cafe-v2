import { Router } from "express";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { query, tek } from "../db.js";
import { ayarlariGetir, fotolariGetir, telefonYaz } from "../servis.js";
import { urunDogrula, kategoriDogrula, ayarDogrula } from "../dogrulama.js";
import { istanbulTarih, tarihYaz } from "../zaman.js";
import { sinirlayici } from "../sinirla.js";

const r = Router();
const girisSiniri = sinirlayici({ adet: 5, dakika: 15 });
const bosMu = (h) => Object.keys(h).length === 0;
const bildir = (req, metin, tur = "basari") => { req.session.bildirim = { metin, tur }; };
// Olmayan kullanıcı adı denendiğinde de karşılaştırılacak sahte bir hash
const SAHTE_HASH = bcrypt.hashSync("bu-sifre-hicbir-zaman-dogru-degil", 12);

/** İşlemden sonra kullanıcıyı geldiği panel sayfasına (filtreleriyle birlikte) geri gönder. */
function geriDon(req, res, varsayilan) {
  try {
    const u = new URL(req.get("referer"));
    if (u.host === req.get("host") && u.pathname.startsWith("/yonetim")) return res.redirect(303, u.pathname + u.search);
  } catch { /* referer yok veya bozuk */ }
  res.redirect(303, varsayilan);
}

/* ---------- Ortak ara katmanlar ---------- */

// CSRF koruması: her oturuma rastgele bir anahtar verilir ve tüm formlara gizli alan
// olarak eklenir. Başka bir siteden gönderilen sahte form bu anahtarı bilemez.
r.use((req, res, next) => {
  req.session.csrf ??= crypto.randomBytes(24).toString("hex");
  res.locals.csrf = req.session.csrf;
  res.locals.yonetici = req.session.yonetici;
  res.set("Cache-Control", "no-store");
  if (req.method === "POST") {
    const gelen = Buffer.from(String(req.body?._csrf ?? ""));
    const beklenen = Buffer.from(req.session.csrf);
    if (gelen.length !== beklenen.length || !crypto.timingSafeEqual(gelen, beklenen)) {
      return res.status(403).render("site/hata", { kod: "csrf", mesaj: "Formun süresi dolmuş. Sayfayı yenileyip tekrar deneyin." });
    }
  }
  next();
});

// Giriş yapılmamışsa giriş sayfasına yönlendir (giriş sayfasının kendisi hariç).
r.use((req, res, next) => {
  if (req.session.yonetici || req.path === "/giris") return next();
  res.redirect(303, `/yonetim/giris?donus=${encodeURIComponent(req.originalUrl)}`);
});

// :id parametresi sayı değilse doğrudan 404
r.param("id", (req, res, next, id) => (/^\d{1,9}$/.test(id) ? next() : next("route")));

/* ---------- Giriş / çıkış ---------- */

r.get("/giris", (req, res) => {
  if (req.session.yonetici) return res.redirect("/yonetim");
  res.render("yonetim/giris", { hata: null, kullanici: "", donus: req.query.donus ?? "" });
});

//giriş yap
r.post("/giris", async (req, res) => {
  const { kullanici = "", sifre = "", donus = "" } = req.body;
  const goster = (hata, durum) => res.status(durum).render("yonetim/giris", { hata, kullanici, donus });

  if (girisSiniri.asildiMi(req.ip)) return goster("Çok fazla hatalı deneme. 15 dakika sonra tekrar deneyin.", 429);

  const y = await tek("SELECT id, kullanici, sifre_hash FROM yoneticiler WHERE kullanici = $1", [kullanici.trim()]);
  // Kullanıcı yoksa da bcrypt çalıştırılır; böylece yanıt süresinden kullanıcı adı tahmin edilemez.
  const dogru = await bcrypt.compare(sifre, y?.sifre_hash ?? SAHTE_HASH);
  if (!y || !dogru) {
    girisSiniri.kaydet(req.ip);
    return goster("Kullanıcı adı veya şifre hatalı.", 401);
  }
  girisSiniri.sifirla(req.ip);
  req.session.yonetici = { id: y.id, kullanici: y.kullanici };
  // Sadece site içi adreslere dön (açık yönlendirme açığını önler)
  res.redirect(303, /^\/yonetim(\/|$|\?)/.test(donus) ? donus : "/yonetim");
});

r.post("/cikis", (req, res) => {
  req.session = null;
  res.redirect(303, "/yonetim/giris");
});

/* ---------- Pano ---------- */

r.get("/", async (req, res) => {
  const bugun = istanbulTarih(0);
  const [sayilar, bugunku] = await Promise.all([
    tek(`SELECT
           (SELECT count(*)::int FROM rezervasyonlar WHERE durum = 'bekliyor' AND tarih >= $1) AS bekleyen,
           (SELECT count(*)::int FROM rezervasyonlar WHERE tarih = $1 AND durum <> 'reddedildi') AS bugun,
           (SELECT count(*)::int FROM urunler WHERE aktif) AS aktif_urun,
           (SELECT count(*)::int FROM urunler WHERE NOT aktif) AS gizli_urun`, [bugun]),
    rezervasyonlariGetir({ durum: "", zaman: "bugun" }),
  ]);
  res.render("yonetim/panel", { sayilar, bugunku, bugunMetni: tarihYaz(bugun) });
});

/* ---------- Ürünler ---------- */

async function kategoriListesi() {
  return query("SELECT id, ad FROM kategoriler ORDER BY sira, id");
}

r.get("/urunler", async (req, res) => {
  const q = String(req.query.q ?? "").trim();
  const kategori = /^\d+$/.test(req.query.kategori ?? "") ? Number(req.query.kategori) : null;
  const urunler = await query(
    `SELECT u.id, u.ad, u.fiyat, u.foto, u.aktif, u.vitrin_aciklama, k.ad AS kategori
       FROM urunler u JOIN kategoriler k ON k.id = u.kategori_id
      WHERE ($1::text = '' OR u.ad ILIKE '%' || $1::text || '%')
        AND ($2::int IS NULL OR u.kategori_id = $2)
      ORDER BY k.sira, k.id, u.sira, u.id`,
    [q, kategori],
  );
  res.render("yonetim/urunler", { urunler, kategoriler: await kategoriListesi(), q, kategori });
});

async function urunFormu(res, { urun, hatalar = {}, durum = 200 }) {
  res.status(durum).render("yonetim/urun-form", {
    urun, hatalar, kategoriler: await kategoriListesi(), fotolar: await fotolariGetir(),
  });
}

r.get("/urunler/yeni", (req, res) => {
  const kategori_id = Number(req.query.kategori) || "";
  urunFormu(res, { urun: { aktif: true, kategori_id } });
});

r.post("/urunler", async (req, res) => {
  const kategoriIdleri = (await kategoriListesi()).map((k) => k.id);
  const { veri, hatalar } = urunDogrula(req.body, { kategoriIdleri, fotolar: await fotolariGetir() });
  if (!bosMu(hatalar)) return urunFormu(res, { urun: { ...req.body, aktif: req.body.aktif === "on" }, hatalar, durum: 422 });

  await query(
    `INSERT INTO urunler (kategori_id, ad, fiyat, foto, vitrin_aciklama, aktif, sira)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [veri.kategori_id, veri.ad, veri.fiyat, veri.foto, veri.vitrin_aciklama, veri.aktif, veri.sira],
  );
  bildir(req, `“${veri.ad}” menüye eklendi.`);
  res.redirect(303, "/yonetim/urunler");
});

r.get("/urunler/:id", async (req, res, next) => {
  const urun = await tek("SELECT * FROM urunler WHERE id = $1", [req.params.id]);
  if (!urun) return next();
  urunFormu(res, { urun });
});

r.post("/urunler/:id", async (req, res, next) => {
  const kategoriIdleri = (await kategoriListesi()).map((k) => k.id);
  const { veri, hatalar } = urunDogrula(req.body, { kategoriIdleri, fotolar: await fotolariGetir() });
  if (!bosMu(hatalar)) {
    return urunFormu(res, { urun: { ...req.body, id: req.params.id, aktif: req.body.aktif === "on" }, hatalar, durum: 422 });
  }
  const sonuc = await query(
    `UPDATE urunler SET kategori_id = $1, ad = $2, fiyat = $3, foto = $4, vitrin_aciklama = $5,
            aktif = $6, sira = $7, guncellendi = now()
      WHERE id = $8 RETURNING id`,
    [veri.kategori_id, veri.ad, veri.fiyat, veri.foto, veri.vitrin_aciklama, veri.aktif, veri.sira, req.params.id],
  );
  if (!sonuc.length) return next();
  bildir(req, `“${veri.ad}” güncellendi.`);
  res.redirect(303, "/yonetim/urunler");
});

// Ürünü silmeden menüde gizle / tekrar göster (ör. "bugün cheesecake kalmadı")
r.post("/urunler/:id/gorunurluk", async (req, res, next) => {
  const u = await tek("UPDATE urunler SET aktif = NOT aktif, guncellendi = now() WHERE id = $1 RETURNING ad, aktif", [req.params.id]);
  if (!u) return next();
  bildir(req, u.aktif ? `“${u.ad}” tekrar menüde.` : `“${u.ad}” menüden gizlendi.`);
  geriDon(req, res, "/yonetim/urunler");
});

r.post("/urunler/:id/sil", async (req, res, next) => {
  const u = await tek("DELETE FROM urunler WHERE id = $1 RETURNING ad", [req.params.id]);
  if (!u) return next();
  bildir(req, `“${u.ad}” silindi.`);
  res.redirect(303, "/yonetim/urunler");
});

/* ---------- Kategoriler ---------- */

async function kategorilerSayfasi(res, { yeni = {}, hatalar = {}, durum = 200 } = {}) {
  const kategoriler = await query(
    `SELECT k.id, k.ad, k.slug, k.sira, count(u.id)::int AS urun_sayisi
       FROM kategoriler k LEFT JOIN urunler u ON u.kategori_id = k.id
      GROUP BY k.id ORDER BY k.sira, k.id`,
  );
  res.status(durum).render("yonetim/kategoriler", { kategoriler, yeni, hatalar });
}

r.get("/kategoriler", (req, res) => kategorilerSayfasi(res));

/** Aynı adreste (slug) başka kategori varsa sonuna -2, -3 ekler. */
async function benzersizSlug(slug, haricId = 0) {
  let aday = slug;
  for (let i = 2; await tek("SELECT 1 FROM kategoriler WHERE slug = $1 AND id <> $2", [aday, haricId]); i++) aday = `${slug}-${i}`;
  return aday;
}

r.post("/kategoriler", async (req, res) => {
  const { veri, hatalar } = kategoriDogrula(req.body);
  if (!bosMu(hatalar)) return kategorilerSayfasi(res, { yeni: req.body, hatalar, durum: 422 });
  if (!req.body.sira) veri.sira = (await tek("SELECT coalesce(max(sira), 0) + 1 AS s FROM kategoriler")).s;
  await query("INSERT INTO kategoriler (slug, ad, sira) VALUES ($1, $2, $3)", [await benzersizSlug(veri.slug), veri.ad, veri.sira]);
  bildir(req, `“${veri.ad}” kategorisi eklendi.`);
  res.redirect(303, "/yonetim/kategoriler");
});

r.get("/kategoriler/:id", async (req, res, next) => {
  const kategori = await tek("SELECT * FROM kategoriler WHERE id = $1", [req.params.id]);
  if (!kategori) return next();
  res.render("yonetim/kategori-form", { kategori, hatalar: {} });
});

r.post("/kategoriler/:id", async (req, res, next) => {
  const { veri, hatalar } = kategoriDogrula(req.body);
  if (!bosMu(hatalar)) return res.status(422).render("yonetim/kategori-form", { kategori: { ...req.body, id: req.params.id }, hatalar });
  const k = await tek("UPDATE kategoriler SET ad = $1, slug = $2, sira = $3 WHERE id = $4 RETURNING ad",
    [veri.ad, await benzersizSlug(veri.slug, req.params.id), veri.sira, req.params.id]);
  if (!k) return next();
  bildir(req, `“${k.ad}” kategorisi güncellendi.`);
  res.redirect(303, "/yonetim/kategoriler");
});

r.post("/kategoriler/:id/sil", async (req, res, next) => {
  const k = await tek(
    "SELECT ad, (SELECT count(*)::int FROM urunler WHERE kategori_id = $1) AS urun_sayisi FROM kategoriler WHERE id = $1",
    [req.params.id],
  );
  if (!k) return next();
  if (k.urun_sayisi > 0) {
    bildir(req, `“${k.ad}” kategorisinde ${k.urun_sayisi} ürün var. Önce ürünleri silin veya başka kategoriye taşıyın.`, "hata");
  } else {
    await query("DELETE FROM kategoriler WHERE id = $1", [req.params.id]);
    bildir(req, `“${k.ad}” kategorisi silindi.`);
  }
  res.redirect(303, "/yonetim/kategoriler");
});

/* ---------- Rezervasyonlar ---------- */

const DURUMLAR = { bekliyor: "Bekliyor", onaylandi: "Onaylandı", reddedildi: "Reddedildi" };

async function rezervasyonlariGetir({ durum, zaman }) {
  const bugun = istanbulTarih(0);
  const tarihKosulu = {
    bugun: "tarih = $2",
    yaklasan: "tarih >= $2",
    gecmis: "tarih < $2",
    tumu: "$2::date IS NOT NULL",
  }[zaman] ?? "tarih >= $2";
  const satirlar = await query(
    `SELECT id, ad_soyad, telefon, to_char(tarih, 'YYYY-MM-DD') AS tarih, to_char(saat, 'HH24:MI') AS saat,
            kisi, notlar, durum
       FROM rezervasyonlar
      WHERE ($1::text = '' OR durum = $1::text) AND ${tarihKosulu}
      ORDER BY tarih ${zaman === "gecmis" ? "DESC" : "ASC"}, saat`,
    [DURUMLAR[durum] ? durum : "", bugun],
  );
  return satirlar.map((s) => ({
    ...s,
    tarihMetni: tarihYaz(s.tarih),
    telefonMetni: telefonYaz(s.telefon),
    durumMetni: DURUMLAR[s.durum],
    whatsapp: whatsappMesaji(s),
  }));
}

/** Müşteriye gönderilecek hazır WhatsApp mesajı (kafe sahibi tek dokunuşla gönderir). */
function whatsappMesaji(s) {
  const ilkAd = s.ad_soyad.split(" ")[0];
  const zaman = `${tarihYaz(s.tarih)} saat ${s.saat.replace(":", ".")}`;
  const metin = {
    onaylandi: `Merhaba ${ilkAd}, Özdemir Cafe'den yazıyoruz. ${zaman} için ${s.kisi} kişilik masanız hazır olacak. Görüşmek üzere!`,
    reddedildi: `Merhaba ${ilkAd}, Özdemir Cafe'den yazıyoruz. Maalesef ${zaman} için yerimiz dolu. Başka bir saat uygun olur mu?`,
    bekliyor: `Merhaba ${ilkAd}, Özdemir Cafe'den yazıyoruz. ${zaman} için ${s.kisi} kişilik rezervasyon talebinizi aldık.`,
  }[s.durum];
  return `https://wa.me/90${s.telefon}?text=${encodeURIComponent(metin)}`;
}

r.get("/rezervasyonlar", async (req, res) => {
  const durum = String(req.query.durum ?? "");
  const zaman = ["bugun", "yaklasan", "gecmis", "tumu"].includes(req.query.zaman) ? req.query.zaman : "yaklasan";
  res.render("yonetim/rezervasyonlar", { rezervasyonlar: await rezervasyonlariGetir({ durum, zaman }), durum, zaman, DURUMLAR });
});

r.post("/rezervasyonlar/:id/durum", async (req, res, next) => {
  const durum = req.body.durum;
  if (!DURUMLAR[durum]) return res.status(422).render("site/hata", { kod: "durum", mesaj: "Geçersiz durum." });
  const s = await tek("UPDATE rezervasyonlar SET durum = $1 WHERE id = $2 RETURNING ad_soyad", [durum, req.params.id]);
  if (!s) return next();
  bildir(req, `${s.ad_soyad} adına rezervasyon: ${DURUMLAR[durum].toLocaleLowerCase("tr")}. Müşteriye WhatsApp'tan haber vermeyi unutmayın.`);
  geriDon(req, res, "/yonetim/rezervasyonlar");
});

r.post("/rezervasyonlar/:id/sil", async (req, res, next) => {
  const s = await tek("DELETE FROM rezervasyonlar WHERE id = $1 RETURNING ad_soyad", [req.params.id]);
  if (!s) return next();
  bildir(req, `${s.ad_soyad} adına rezervasyon silindi.`);
  geriDon(req, res, "/yonetim/rezervasyonlar");
});

/* ---------- Ayarlar ---------- */

r.get("/ayarlar", async (req, res) => {
  res.render("yonetim/ayarlar", { saatler: await ayarlariGetir(), hatalar: {}, sifreHatalari: {} });
});

r.post("/ayarlar", async (req, res) => {
  const { veri, hatalar } = ayarDogrula(req.body);
  if (!bosMu(hatalar)) return res.status(422).render("yonetim/ayarlar", { saatler: req.body, hatalar, sifreHatalari: {} });
  for (const [anahtar, deger] of Object.entries(veri)) {
    await query("INSERT INTO ayarlar (anahtar, deger) VALUES ($1, $2) ON CONFLICT (anahtar) DO UPDATE SET deger = $2", [anahtar, deger]);
  }
  bildir(req, "Çalışma saatleri güncellendi. Sitedeki açık/kapalı göstergesi yeni saatlere göre çalışıyor.");
  res.redirect(303, "/yonetim/ayarlar");
});

r.post("/sifre", async (req, res) => {
  const { mevcut = "", yeni = "", yeni2 = "" } = req.body;
  const sifreHatalari = {};
  const y = await tek("SELECT sifre_hash FROM yoneticiler WHERE id = $1", [req.session.yonetici.id]);
  if (!y || !(await bcrypt.compare(mevcut, y.sifre_hash))) sifreHatalari.mevcut = "Mevcut şifre hatalı.";
  if (yeni.length < 10) sifreHatalari.yeni = "Yeni şifre en az 10 karakter olmalı.";
  else if (yeni !== yeni2) sifreHatalari.yeni2 = "Şifreler eşleşmiyor.";
  if (!bosMu(sifreHatalari)) {
    return res.status(422).render("yonetim/ayarlar", { saatler: await ayarlariGetir(), hatalar: {}, sifreHatalari });
  }
  await query("UPDATE yoneticiler SET sifre_hash = $1 WHERE id = $2", [await bcrypt.hash(yeni, 12), req.session.yonetici.id]);
  bildir(req, "Şifreniz değiştirildi.");
  res.redirect(303, "/yonetim/ayarlar");
});

export default r;