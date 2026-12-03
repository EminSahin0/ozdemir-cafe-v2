/* Tarayıcıdaki "required", "min", "pattern" gibi kontroller kullanıcıya
 * hızlı geri bildirim içindir ama atlatılabilir. Asıl güvence buradadır:
 * her form verisi veritabanına yazılmadan önce bu fonksiyonlardan geçer.
 *
 * Her fonksiyon { veri, hatalar } döndürür:
 *   veri    → temizlenmiş, doğru tipe çevrilmiş değerler
 *   hatalar → { alanAdi: "Kullanıcıya gösterilecek mesaj" }; boşsa form geçerli
 */
import { istanbulTarih, istanbulDakika, dakika } from "./zaman.js";

const metin = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "");
const tamSayi = (v) => (/^\d+$/.test(String(v ?? "").trim()) ? Number(v) : NaN);

/** "0532 123 45 67", "+90 532…", "532-123-4567" → "5321234567". Geçersizse null. */
export function telefonTemizle(v) {
  let r = String(v ?? "").replace(/\D/g, "");
  if (r.startsWith("90") && r.length === 12) r = r.slice(2);
  if (r.startsWith("0") && r.length === 11) r = r.slice(1);
  return /^5\d{9}$/.test(r) ? r : null;
}

export function rezervasyonDogrula(govde, saatler) {
  const hatalar = {};
  const veri = {
    ad_soyad: metin(govde.ad_soyad),
    telefon: telefonTemizle(govde.telefon),
    tarih: metin(govde.tarih),
    saat: metin(govde.saat),
    kisi: tamSayi(govde.kisi),
    notlar: metin(govde.notlar) || null,
  };

  if (veri.ad_soyad.length < 3) hatalar.ad_soyad = "Adınızı ve soyadınızı yazın.";
  else if (veri.ad_soyad.length > 60) hatalar.ad_soyad = "En fazla 60 karakter.";
  else if (/[0-9<>]/.test(veri.ad_soyad)) hatalar.ad_soyad = "Ad soyad rakam veya özel karakter içeremez.";

  if (!veri.telefon) hatalar.telefon = "Geçerli bir cep telefonu girin (ör. 0532 123 45 67).";

  const bugun = istanbulTarih(0);
  const sonGun = istanbulTarih(60);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(veri.tarih) || Number.isNaN(Date.parse(veri.tarih))) hatalar.tarih = "Bir tarih seçin.";
  else if (veri.tarih < bugun) hatalar.tarih = "Geçmiş bir tarih seçilemez.";
  else if (veri.tarih > sonGun) hatalar.tarih = "En fazla 60 gün sonrası için rezervasyon alıyoruz.";

  // Masa, kapanıştan en geç 1 saat önce ayırtılabilir.
  const ac = dakika(saatler.acilis), sonSaat = dakika(saatler.kapanis) - 60;
  if (!/^\d{2}:\d{2}$/.test(veri.saat)) hatalar.saat = "Bir saat seçin.";
  else if (dakika(veri.saat) < ac || dakika(veri.saat) > sonSaat) {
    hatalar.saat = `${saatler.acilis.replace(":", ".")} ile ${saatYaz(sonSaat)} arasında bir saat seçin.`;
  } else if (!hatalar.tarih && veri.tarih === bugun && dakika(veri.saat) <= istanbulDakika() + 30) {
    hatalar.saat = "Bugün için en az 30 dakika sonrasını seçin.";
  }

  if (!Number.isInteger(veri.kisi) || veri.kisi < 1) hatalar.kisi = "Kişi sayısını girin.";
  else if (veri.kisi > 40) hatalar.kisi = "40 kişiden kalabalık gruplar için lütfen bizi arayın.";

  if (veri.notlar && veri.notlar.length > 300) hatalar.notlar = "Not en fazla 300 karakter olabilir.";

  return { veri, hatalar };
}

export function urunDogrula(govde, { kategoriIdleri, fotolar }) {
  const hatalar = {};
  const veri = {
    ad: metin(govde.ad),
    kategori_id: tamSayi(govde.kategori_id),
    fiyat: tamSayi(govde.fiyat),
    foto: metin(govde.foto) || null,
    vitrin_aciklama: metin(govde.vitrin_aciklama) || null,
    aktif: govde.aktif === "on",
    sira: govde.sira === "" || govde.sira == null ? 0 : tamSayi(govde.sira),
  };
   
  //ürün kontrolleri
  if (veri.ad.length < 2) hatalar.ad = "Ürün adı en az 2 karakter olmalı.";
  else if (veri.ad.length > 60) hatalar.ad = "Ürün adı en fazla 60 karakter olabilir.";

  if (!kategoriIdleri.includes(veri.kategori_id)) hatalar.kategori_id = "Bir kategori seçin.";

  if (Number.isNaN(veri.fiyat)) hatalar.fiyat = "Fiyatı tam sayı olarak girin (ör. 120).";
  else if (veri.fiyat < 1 || veri.fiyat > 10000) hatalar.fiyat = "Fiyat 1 ile 10.000 TL arasında olmalı.";

  if (veri.foto && !fotolar.includes(veri.foto)) hatalar.foto = "Listeden bir fotoğraf seçin.";

  if (veri.vitrin_aciklama) {
    if (veri.vitrin_aciklama.length > 80) hatalar.vitrin_aciklama = "Vitrin açıklaması en fazla 80 karakter.";
    else if (!veri.foto) hatalar.vitrin_aciklama = "Vitrinde çıkması için ürünün fotoğrafı olmalı.";
  }

  if (Number.isNaN(veri.sira) || veri.sira > 999) hatalar.sira = "Sıra 0 ile 999 arasında bir sayı olmalı.";

  return { veri, hatalar };
}

export function kategoriDogrula(govde) {
  const hatalar = {};
  const veri = { ad: metin(govde.ad), sira: govde.sira === "" || govde.sira == null ? 0 : tamSayi(govde.sira) };
  veri.slug = slugYap(veri.ad);
  if (veri.ad.length < 2 || veri.ad.length > 40) hatalar.ad = "Kategori adı 2–40 karakter olmalı.";
  else if (!veri.slug) hatalar.ad = "Kategori adında en az bir harf olmalı.";
  if (Number.isNaN(veri.sira) || veri.sira > 999) hatalar.sira = "Sıra 0 ile 999 arasında bir sayı olmalı.";
  return { veri, hatalar };
}

export function ayarDogrula(govde) {
  const hatalar = {};
  const veri = { acilis: metin(govde.acilis), kapanis: metin(govde.kapanis) };
  const saatMi = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  if (!saatMi(veri.acilis)) hatalar.acilis = "Saati SS:DD biçiminde girin.";
  if (!saatMi(veri.kapanis)) hatalar.kapanis = "Saati SS:DD biçiminde girin.";
  else if (!hatalar.acilis && dakika(veri.kapanis) - dakika(veri.acilis) < 120) {
    hatalar.kapanis = "Kapanış, açılıştan en az 2 saat sonra olmalı (gece yarısını geçen saatler desteklenmez).";
  }
  return { veri, hatalar };
}

/** "Meyve Suları & Gazlı" → "meyve-sulari-gazli" */
export function slugYap(s) {
  return s.toLocaleLowerCase("tr")//türkçe kurallarına göre küçük harf yapar
    .replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c])
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")//baştaki ve sondaki tireyi siler
    .slice(0, 40);//max 40 karakter 
}

function saatYaz(dk) {
  return `${String(Math.floor(dk / 60)).padStart(2, "0")}.${String(dk % 60).padStart(2, "0")}`;
}//dkyı 60 a böl tek hane ise başına 0 ekle 