/*
 * ORTAK VERİ İŞLEMLERİ
 * Hem site hem yönetim paneli hem API tarafından kullanılan sorgular.
 */
import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { query } from "./db.js";

/** Çalışma saatleri: { acilis: "08:00", kapanis: "23:00" } */
export async function ayarlariGetir() {
  const satirlar = await query("SELECT anahtar, deger FROM ayarlar");
  return Object.fromEntries(satirlar.map((s) => [s.anahtar, s.deger]));
}

/**
 * Menü, kategorilere gruplanmış hâlde.
 * sadeceAktif=true → müşteriye görünen menü (gizlenen ürünler ve boş kategoriler hariç)
 */
export async function menuGetir({ sadeceAktif = true } = {}) {
  const kategoriler = await query("SELECT id, slug, ad FROM kategoriler ORDER BY sira, id");
  const urunler = await query(
    `SELECT id, kategori_id, ad, fiyat, foto, vitrin_aciklama, aktif
       FROM urunler ${sadeceAktif ? "WHERE aktif" : ""}
      ORDER BY sira, id`,
  );
  return kategoriler
    .map((k) => ({ ...k, urunler: urunler.filter((u) => u.kategori_id === k.id) }))
    .filter((k) => !sadeceAktif || k.urunler.length > 0);
}

/** Menünün en son değiştiği ay, ör. "Kasım 2026" */
export async function sonGuncelleme() {
  const [{ son }] = await query("SELECT max(guncellendi) AS son FROM urunler");
  if (!son) return "";
  return new Intl.DateTimeFormat("tr-TR", { month: "long", year: "numeric", timeZone: "Europe/Istanbul" }).format(new Date(son));
}

/**
 * public/img klasöründe üç boyutu da (xs, sm, lg) bulunan fotoğrafların kök adları.
 * Yönetim panelindeki fotoğraf seçim listesi buradan dolar.
 */
let fotoOnbellek;
export async function fotolariGetir() {
  if (fotoOnbellek) return fotoOnbellek;
  const klasor = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "img");
  const dosyalar = new Set(await readdir(klasor));
  fotoOnbellek = [...dosyalar]
    .filter((d) => d.endsWith("-sm.webp"))
    .map((d) => d.slice(0, -"-sm.webp".length))
    .filter((k) => dosyalar.has(`${k}-xs.webp`) && dosyalar.has(`${k}-lg.webp`))
    .sort();
  return fotoOnbellek;
}

/** "5321234567" → "0532 123 45 67" */
export function telefonYaz(t) {
  return `0${t.slice(0, 3)} ${t.slice(3, 6)} ${t.slice(6, 8)} ${t.slice(8)}`;
}