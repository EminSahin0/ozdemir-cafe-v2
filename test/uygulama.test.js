/*
 * UÇTAN UCA TESTLER: `npm test`
 * Uygulamayı geçici (bellekte) bir PostgreSQL ile gerçek bir portta başlatır ve
 * bir kullanıcının yapacağı istekleri sırayla gönderir.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";

process.env.DB_YOLU = "memory";
process.env.ADMIN_KULLANICI = "test";
process.env.ADMIN_SIFRE = "test-sifresi-123";

const { baglan, kapat, tek } = await import("../src/db.js");
const { tohumla } = await import("../src/tohum.js");
const { uygulamaOlustur } = await import("../src/app.js");
const { istanbulTarih } = await import("../src/zaman.js");

let sunucu, adres;
const cerezler = new Map();

/** Çerezleri hatırlayan küçük bir fetch sarmalayıcısı (tarayıcı gibi davranır). */
async function istek(yol, { form, ...ayar } = {}) {
  const res = await fetch(adres + yol, {
    redirect: "manual",
    ...ayar,
    method: form ? "POST" : "GET",
    headers: {
      cookie: [...cerezler].map(([k, v]) => `${k}=${v}`).join("; "),
      ...(form && { "content-type": "application/x-www-form-urlencoded" }),
    },
    body: form ? new URLSearchParams(form) : undefined,
  });
  for (const c of res.headers.getSetCookie()) {
    const cift = c.split(";")[0];
    const esit = cift.indexOf("="); // değer base64 olduğu için "=" içerebilir; ilkinden böl
    cerezler.set(cift.slice(0, esit), cift.slice(esit + 1));
  }
  return { durum: res.status, konum: res.headers.get("location"), metin: await res.text() };
}
const csrfAl = (html) => html.match(/name="_csrf" value="([^"]+)"/)[1];

before(async () => {
  await baglan();
  await tohumla();
  await new Promise((ok) => { sunucu = uygulamaOlustur().listen(0, ok); });
  adres = `http://127.0.0.1:${sunucu.address().port}`;
});
after(async () => {
  sunucu.close();
  await kapat();
});

test("ana sayfa menüyü veritabanından gösterir", async () => {
  const { durum, metin } = await istek("/");
  assert.equal(durum, 200);
  assert.match(metin, /Espresso/);
  assert.match(metin, /id="k-sicak"/);
  assert.match(metin, /En çok sevilenler/);
});

test("rezervasyon: geçersiz form 422 ve hata mesajı döner", async () => {
  const { durum, metin } = await istek("/rezervasyon", {
    form: { ad_soyad: "A", telefon: "123", tarih: "2000-01-01", saat: "03:00", kisi: "0" },
  });
  assert.equal(durum, 422);
  assert.match(metin, /Adınızı ve soyadınızı yazın/);
  assert.match(metin, /Geçerli bir cep telefonu/);
  assert.match(metin, /Geçmiş bir tarih/);
  assert.match(metin, /Kişi sayısını girin/);
  assert.equal((await tek("SELECT count(*)::int AS n FROM rezervasyonlar")).n, 0);
});

test("rezervasyon: geçerli form kaydedilir ve teşekkür sayfasına yönlendirir", async () => {
  const yarin = istanbulTarih(1);
  const r = await istek("/rezervasyon", {
    form: { ad_soyad: "Ayşe Yılmaz", telefon: "0532 123 45 67", tarih: yarin, saat: "14:30", kisi: "4", notlar: "Doğum günü" },
  });
  assert.equal(r.durum, 303);
  assert.equal(r.konum, "/rezervasyon/tesekkurler");
  const t = await istek("/rezervasyon/tesekkurler");
  assert.match(t.metin, /Teşekkürler Ayşe/);
  assert.match(t.metin, /0532 123 45 67/);
  const kayit = await tek("SELECT telefon, kisi, durum FROM rezervasyonlar");
  assert.deepEqual(kayit, { telefon: "5321234567", kisi: 4, durum: "bekliyor" });
});

test("rezervasyon: bal küpü alanını dolduran bot kaydedilmez", async () => {
  await istek("/rezervasyon", {
    form: { ad_soyad: "Bot Bot", telefon: "05321234567", tarih: istanbulTarih(1), saat: "14:30", kisi: "2", web_sitesi: "spam.example" },
  });
  assert.equal((await tek("SELECT count(*)::int AS n FROM rezervasyonlar")).n, 1);
});

test("yönetim: giriş yapmadan erişilemez", async () => {
  const r = await istek("/yonetim/urunler");
  assert.equal(r.durum, 303);
  assert.match(r.konum, /^\/yonetim\/giris/);
});

test("yönetim: hatalı şifre reddedilir, doğru şifreyle giriş yapılır", async () => {
  const sayfa = await istek("/yonetim/giris");
  const csrf = csrfAl(sayfa.metin);
  const yanlis = await istek("/yonetim/giris", { form: { _csrf: csrf, kullanici: "test", sifre: "yanlis" } });
  assert.equal(yanlis.durum, 401);
  const dogru = await istek("/yonetim/giris", { form: { _csrf: csrf, kullanici: "test", sifre: "test-sifresi-123" } });
  assert.equal(dogru.durum, 303);
  assert.equal(dogru.konum, "/yonetim");
  const pano = await istek("/yonetim");
  assert.match(pano.metin, /Onay bekleyen rezervasyon/);
});

test("yönetim: CSRF anahtarı olmayan istek reddedilir", async () => {
  const r = await istek("/yonetim/urunler", { form: { ad: "Sahte", kategori_id: "1", fiyat: "1" } });
  assert.equal(r.durum, 403);
});

test("ürün CRUD: ekle → listele → güncelle → gizle → sil", async () => {
  const csrf = csrfAl((await istek("/yonetim/urunler/yeni")).metin);
  const kat = await tek("SELECT id FROM kategoriler WHERE slug = 'tatli'");

  // Doğrulama: fiyat boş, vitrin açıklaması var ama fotoğraf yok
  const hatali = await istek("/yonetim/urunler", { form: { _csrf: csrf, ad: "Sufle", kategori_id: kat.id, fiyat: "", vitrin_aciklama: "Sıcacık" } });
  assert.equal(hatali.durum, 422);
  assert.match(hatali.metin, /Fiyatı tam sayı olarak girin/);
  assert.match(hatali.metin, /fotoğrafı olmalı/);

  // Ekle
  const ekle = await istek("/yonetim/urunler", { form: { _csrf: csrf, ad: "Sufle", kategori_id: kat.id, fiyat: "140", aktif: "on" } });
  assert.equal(ekle.durum, 303);
  const { id } = await tek("SELECT id FROM urunler WHERE ad = 'Sufle'");
  assert.match((await istek("/")).metin, /Sufle[\s\S]*?140 TL/);

  // Listele + ara
  const liste = await istek("/yonetim/urunler?q=suf");
  assert.match(liste.metin, /Sufle/);
  assert.doesNotMatch(liste.metin, /Espresso/);

  // Güncelle
  const guncelle = await istek(`/yonetim/urunler/${id}`, { form: { _csrf: csrf, ad: "Sufle", kategori_id: kat.id, fiyat: "150", aktif: "on" } });
  assert.equal(guncelle.durum, 303);
  assert.match((await istek("/")).metin, /Sufle[\s\S]*?150 TL/);

  // Gizle: müşteri menüsünden kalkar, veritabanında durur
  await istek(`/yonetim/urunler/${id}/gorunurluk`, { form: { _csrf: csrf } });
  assert.doesNotMatch((await istek("/")).metin, /Sufle/);
  assert.equal((await tek("SELECT aktif FROM urunler WHERE id = $1", [id])).aktif, false);

  // Sil
  const sil = await istek(`/yonetim/urunler/${id}/sil`, { form: { _csrf: csrf } });
  assert.equal(sil.durum, 303);
  assert.equal(await tek("SELECT id FROM urunler WHERE id = $1", [id]), undefined);
});

test("kategori: içinde ürün olan kategori silinmez, boş olan silinir", async () => {
  const csrf = csrfAl((await istek("/yonetim/kategoriler")).metin);
  const dolu = await tek("SELECT id FROM kategoriler WHERE slug = 'sicak'");
  await istek(`/yonetim/kategoriler/${dolu.id}/sil`, { form: { _csrf: csrf } });
  assert.ok(await tek("SELECT id FROM kategoriler WHERE id = $1", [dolu.id]));
  assert.match((await istek("/yonetim/kategoriler")).metin, /Önce ürünleri silin/);

  await istek("/yonetim/kategoriler", { form: { _csrf: csrf, ad: "Kahvaltılıklar" } });
  const yeni = await tek("SELECT id, slug FROM kategoriler WHERE ad = 'Kahvaltılıklar'");
  assert.equal(yeni.slug, "kahvaltiliklar");
  await istek(`/yonetim/kategoriler/${yeni.id}/sil`, { form: { _csrf: csrf } });
  assert.equal(await tek("SELECT id FROM kategoriler WHERE id = $1", [yeni.id]), undefined);
});

test("rezervasyon yönetimi: listele → onayla → sil", async () => {
  const sayfa = await istek("/yonetim/rezervasyonlar");
  assert.match(sayfa.metin, /Ayşe Yılmaz/);
  assert.match(sayfa.metin, /wa\.me\/905321234567/);
  const csrf = csrfAl(sayfa.metin);
  const { id } = await tek("SELECT id FROM rezervasyonlar");

  await istek(`/yonetim/rezervasyonlar/${id}/durum`, { form: { _csrf: csrf, durum: "onaylandi" } });
  assert.equal((await tek("SELECT durum FROM rezervasyonlar WHERE id = $1", [id])).durum, "onaylandi");

  const gecersiz = await istek(`/yonetim/rezervasyonlar/${id}/durum`, { form: { _csrf: csrf, durum: "hack" } });
  assert.equal(gecersiz.durum, 422);

  await istek(`/yonetim/rezervasyonlar/${id}/sil`, { form: { _csrf: csrf } });
  assert.equal((await tek("SELECT count(*)::int AS n FROM rezervasyonlar")).n, 0);
});

test("ayarlar: saat değişince sitede görünür", async () => {
  const csrf = csrfAl((await istek("/yonetim/ayarlar")).metin);
  const hatali = await istek("/yonetim/ayarlar", { form: { _csrf: csrf, acilis: "22:00", kapanis: "23:00" } });
  assert.equal(hatali.durum, 422);
  await istek("/yonetim/ayarlar", { form: { _csrf: csrf, acilis: "09:00", kapanis: "22:00" } });
  const site = await istek("/");
  assert.match(site.metin, /data-acilis="09:00"/);
  assert.match(site.metin, /09\.00–22\.00/);
});

test("API: /api/menu JSON döner", async () => {
  const r = await fetch(`${adres}/api/menu`);
  assert.equal(r.status, 200);
  const veri = await r.json();
  assert.ok(veri.kategoriler.length >= 7);
  assert.equal(veri.kategoriler[0].urunler[0].ad, "Espresso");
});

test("olmayan sayfa 404 döner", async () => {
  const r = await istek("/boyle-bir-sayfa-yok");
  assert.equal(r.durum, 404);
  assert.match(r.metin, /Bu fincan boş çıktı/);
});