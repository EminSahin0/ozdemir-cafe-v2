/*
 * GİRİŞ NOKTASI: `npm start`
 * Veritabanına bağlanır, tabloları ve ilk veriyi hazırlar, sunucuyu başlatır.
 */
import { baglan } from "./db.js";
import { tohumla } from "./tohum.js";
import { uygulamaOlustur } from "./app.js";

// .env dosyası varsa ortam değişkenlerini oradan yükle (Node 20.12+ yerleşik özelliği)
try { process.loadEnvFile(); } catch { /* .env yok, sorun değil */ }

await baglan();
await tohumla();

const port = Number(process.env.PORT ?? 3000);
uygulamaOlustur().listen(port, () => {
  console.log(`Özdemir Cafe hazır → http://localhost:${port}`);
});