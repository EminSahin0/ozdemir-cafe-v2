/*
 * EXPRESS UYGULAMASI
 * --------------------------------------------------------------
 * İstek şu sırayla işlenir:
 *   statik dosyalar (css, js, img) → form verisi okuma → oturum
 *   → ortak şablon değişkenleri → rotalar → 404 → hata sayfası
 */
import express from "express";
import cookieSession from "cookie-session";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";
import siteRotalari from "./rotalar/site.js";
import yonetimRotalari from "./rotalar/yonetim.js";
import apiRotalari from "./rotalar/api.js";

const kok = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const uretim = process.env.NODE_ENV === "production";

export function uygulamaOlustur() {
  const app = express();
  app.set("view engine", "ejs");
  app.set("views", path.join(kok, "views"));
  app.set("trust proxy", 1); // Render, isteği bir proxy üzerinden iletir; HTTPS bilgisini ondan al
  app.disable("x-powered-by");

  // Temel güvenlik başlıkları
  app.use((req, res, next) => {
    res.set({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "SAMEORIGIN",
    });
    next();
  });

  app.use(express.static(path.join(kok, "public"), { maxAge: uretim ? "7d" : 0 }));
  app.use(express.urlencoded({ extended: false, limit: "20kb" }));

  // Oturum: imzalı çerezde tutulur. Gizli anahtar ortam değişkeninden gelir, koda yazılmaz.
  const gizli = process.env.SESSION_SECRET;
  if (uretim && !gizli) throw new Error("SESSION_SECRET ortam değişkeni tanımlanmalı.");
  app.use(cookieSession({
    name: "oc_oturum",
    secret: gizli ?? "yalnizca-gelistirme-icin",
    httpOnly: true,
    sameSite: "lax",
    secure: uretim,
    maxAge: 8 * 60 * 60 * 1000, // 8 saat
  }));

  // Tüm şablonlarda kullanılabilen değişkenler
  app.use((req, res, next) => {
    // Tek seferlik bildirim ("Ürün kaydedildi" gibi). Gösterilince silinir.
    res.locals.bildirim = req.session.bildirim;
    delete req.session.bildirim;
    res.locals.siteUrl = (process.env.SITE_URL ?? `${req.protocol}://${req.get("host")}`).replace(/\/$/, "");
    res.locals.yol = req.path;
    next();
  });

  app.use("/", siteRotalari);
  app.use("/yonetim", yonetimRotalari);
  app.use("/api", apiRotalari);

  app.use((req, res) => res.status(404).render("site/404"));

  // Beklenmeyen hata: ayrıntı sunucu günlüğüne yazılır, kullanıcıya sade mesaj gösterilir.
  app.use((err, req, res, next) => {
    const kod = crypto.randomBytes(3).toString("hex");
    console.error(`[hata ${kod}]`, err);
    if (res.headersSent) return next(err);
    res.status(err.status ?? 500).render("site/hata", { kod });
  });

  return app;
}