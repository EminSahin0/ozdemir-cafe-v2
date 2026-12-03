import { Router } from "express";
import { query } from "../db.js";
import { ayarlariGetir, menuGetir, sonGuncelleme, telefonYaz } from "../servis.js";
import { rezervasyonDogrula } from "../dogrulama.js";
import { istanbulTarih, tarihYaz } from "../zaman.js";
import { sinirlayici } from "../sinirla.js";

const r = Router();
const rezSiniri = sinirlayici({ adet: 5, dakika: 60 });

async function anaSayfa(res, { form = {}, hatalar = {}, durum = 200 } = {}) {
  const [kategoriler, saatler, guncelleme] = await Promise.all([menuGetir(), ayarlariGetir(), sonGuncelleme()]);
  const vitrin = kategoriler.flatMap((k) => k.urunler).filter((u) => u.vitrin_aciklama && u.foto);
  res.status(durum).render("site/index", {
    kategoriler, vitrin, saatler, guncelleme, form, hatalar,
    tarihMin: istanbulTarih(0), tarihMax: istanbulTarih(60),
  });
}

r.get("/", (req, res) => anaSayfa(res));

r.post("/rezervasyon", async (req, res) => {
  // Bal küpü (honeypot): insanlar bu gizli alanı görmez; dolduran bottur. Fark ettirmeden yok say.
  if (req.body.web_sitesi) return res.redirect(303, "/rezervasyon/tesekkurler");

  if (rezSiniri.asildiMi(req.ip)) {
    return anaSayfa(res, { form: req.body, durum: 429, hatalar: { genel: "Kısa sürede çok fazla talep gönderildi. Lütfen bizi arayın veya WhatsApp'tan yazın." } });
  }

  const saatler = await ayarlariGetir();
  const { veri, hatalar } = rezervasyonDogrula(req.body, saatler);
  if (Object.keys(hatalar).length) {
    return anaSayfa(res, { form: req.body, hatalar, durum: 422 });
  }

  const { id } = (await query(
    `INSERT INTO rezervasyonlar (ad_soyad, telefon, tarih, saat, kisi, notlar)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [veri.ad_soyad, veri.telefon, veri.tarih, veri.saat, veri.kisi, veri.notlar],
  ))[0];
  rezSiniri.kaydet(req.ip);

  // Teşekkür sayfasında özet gösterebilmek için oturuma yaz (Post/Redirect/Get deseni:
  // sayfa yenilenince form tekrar gönderilmez).
  req.session.sonRezervasyon = { id, ...veri };
  res.redirect(303, "/rezervasyon/tesekkurler");
});

r.get("/rezervasyon/tesekkurler", (req, res) => {
  const rez = req.session.sonRezervasyon;
  res.render("site/tesekkurler", {
    rez: rez && { ...rez, tarihMetni: tarihYaz(rez.tarih), telefonMetni: telefonYaz(rez.telefon) },
  });
});

r.get("/qr", async (req, res) => {
  res.render("site/qr", { saatler: await ayarlariGetir() });
});

r.get("/robots.txt", (req, res) => {
  res.type("text/plain").send(`User-agent: *\nAllow: /\nDisallow: /yonetim\n\nSitemap: ${res.locals.siteUrl}/sitemap.xml\n`);
});

r.get("/sitemap.xml", (req, res) => {
  res.type("application/xml").send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `  <url><loc>${res.locals.siteUrl}/</loc><lastmod>${istanbulTarih(0)}</lastmod></url>\n</urlset>\n`,
  );
});

export default r;