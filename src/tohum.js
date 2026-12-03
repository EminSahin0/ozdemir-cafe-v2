import bcrypt from "bcryptjs";
import { query, tek } from "./db.js";

const MENU = [
  ["sicak", "Sıcak İçecekler", [
    ["Espresso", 80, "espresso"], ["Americano", 80], ["Cappuccino", 110, "latte-art"],
    ["Latteler", 130, "latte-sokak"], ["Flat White", 130], ["Çay", 15, "cay-gerbera"],
    ["Türk Kahvesi", 80, "turk-kahvesi", "Bol köpüklü, geleneksel lezzet"],
  ]],
  ["soguk", "Soğuk İçecekler", [
    ["Ice Americano", 100, "ice-americano"], ["Ice Latte", 120, "ice-latte-uclu"], ["Ice Cappuccino", 120],
    ["Ice Karamel Latte", 150, "karamel-latte", "Katman katman espresso, süt ve karamel"],
    ["Ice Vanilla Latte", 150], ["Ice Chocolate Mocha", 150], ["Ice White Chocolate Mocha", 150],
  ]],
  ["tatli", "Tatlılar", [
    ["Ağlayan Pasta", 100, "aglayan-pasta", "Kakaolu kek, krema ve çikolata sosu"],
    ["Orman Meyveli Pasta", 100, "orman-meyveli-pasta", "Orman meyvesi sosu, bol fıstık"],
    ["Mozaik Pasta", 80, "mozaik-pasta"],
    ["Cheesecake", 120, "cheesecake", "Meyve sosu ve beyaz çikolatayla"],
  ]],
  ["kurabiye", "Kurabiyeler", [
    ["Browni Kurabiye", 20], ["Tahinli Kurabiye", 20], ["Fındık Ezmeli Kurabiye", 25], ["Mısır Gevrekli Kurabiye", 25],
  ]],
  ["atistirmalik", "Atıştırmalıklar", [
    ["Çerez Tabağı", 50], ["Kurabiye Tabağı", 100, "kurabiye-renkli", "Renk renk kurabiyelerden bir tabak"],
  ]],
  ["icetea", "Ice Tea", [
    ["Lipton Şeftali", 70], ["Lipton Mango", 70], ["Lipton Spark Lime & Yuzu", 70], ["Lipton Spark Tropikal", 70],
  ]],
  ["mesrubat", "Meyve Suları & Gazlı İçecekler", [
    ["Tropicana Mix", 70], ["Tropicana Şeftali", 70], ["Tropicana Vişne", 70], ["Cam Pepsi", 60], ["Pepsi", 70],
    ["Yedigün Portakal", 70], ["Avşar Soda", 40], ["Beypazarı Soda", 30], ["Su", 15],
  ]],
];

export async function tohumla() {
  const { sayi } = await tek("SELECT count(*)::int AS sayi FROM kategoriler");
  if (sayi === 0) {
    for (const [ks, [slug, ad, urunler]] of MENU.entries()) {
      const { id } = await tek("INSERT INTO kategoriler (slug, ad, sira) VALUES ($1, $2, $3) RETURNING id", [slug, ad, ks + 1]);
      for (const [us, [uad, fiyat, foto = null, vitrin = null]] of urunler.entries()) {
        await query(
          "INSERT INTO urunler (kategori_id, ad, fiyat, foto, vitrin_aciklama, sira) VALUES ($1, $2, $3, $4, $5, $6)",
          [id, uad, fiyat, foto, vitrin, us + 1],
        );
      }
    }
    console.log("İlk menü verisi eklendi.");
  }

  await query("INSERT INTO ayarlar (anahtar, deger) VALUES ('acilis', '08:00'), ('kapanis', '23:00') ON CONFLICT DO NOTHING");

  // İlk yönetici hesabı ortam değişkenlerinden oluşturulur; şifre koda yazılmaz.
  const yonetici = await tek("SELECT count(*)::int AS sayi FROM yoneticiler");
  if (yonetici.sayi === 0) {
    let kullanici = process.env.ADMIN_KULLANICI;
    let sifre = process.env.ADMIN_SIFRE;
    if (!kullanici || !sifre) {
      if (process.env.NODE_ENV === "production") {
        throw new Error("ADMIN_KULLANICI ve ADMIN_SIFRE ortam değişkenleri tanımlanmalı.");
      }
      kullanici = "admin";
      sifre = "gelistirme";
      console.warn("UYARI: Geliştirme yöneticisi oluşturuldu → admin / gelistirme");
    }
    await query("INSERT INTO yoneticiler (kullanici, sifre_hash) VALUES ($1, $2)", [kullanici, await bcrypt.hash(sifre, 12)]);
  }
}