import { Router } from "express";
import { ayarlariGetir, menuGetir } from "../servis.js";

const r = Router();

r.get("/menu", async (req, res) => {
  const kategoriler = await menuGetir();
  res.set("Cache-Control", "public, max-age=60").json({//bu cevap 60 saniye saklanılabilir
    kategoriler: kategoriler.map((k) => ({
      slug: k.slug,
      ad: k.ad,
      urunler: k.urunler.map((u) => ({
        id: u.id,
        ad: u.ad,
        fiyat: u.fiyat,
        foto: u.foto ? `/img/${u.foto}-sm.webp` : null,
      })),
    })),
  });
});

r.get("/saatler", async (req, res) => {
  const { acilis, kapanis } = await ayarlariGetir();
  res.json({ acilis, kapanis, saatDilimi: "Europe/Istanbul" });
});

export default r;