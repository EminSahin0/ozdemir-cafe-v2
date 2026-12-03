/*  - DATABASE_URL tanımlıysa (canlıda Neon): "pg" paketiyle bağlanılır.
 *  - Tanımlı değilse (bilgisayarda geliştirme): PGlite kullanılır.
 *    PGlite, PostgreSQL'in tarayıcı/Node içinde çalışan sürümüdür;
 *    kurulum gerektirmez, veriyi .veri/ klasöründe saklar.
 * Uygulamanın geri kalanı sadece query() fonksiyonunu kullanır,
 * hangi modda olduğunu bilmez.
 */
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const kok = path.dirname(fileURLToPath(import.meta.url));
let istemci;

export async function baglan() {
  if (process.env.DATABASE_URL) {
    const { default: pg } = await import("pg");
    istemci = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
    console.log("Veritabanı: PostgreSQL (DATABASE_URL)");
  } else {
    const { PGlite } = await import("@electric-sql/pglite");
    // DB_YOLU=memory → testlerde her çalıştırmada boş, geçici veritabanı
    const yol = process.env.DB_YOLU ?? path.join(kok, "..", ".veri", "pg");
    if (yol !== "memory") await mkdir(path.dirname(yol), { recursive: true });
    istemci = yol === "memory" ? new PGlite() : new PGlite(yol);
    console.log(`Veritabanı: PGlite (${yol})`);
  }
  // Tablolar yoksa oluştur (CREATE TABLE IF NOT EXISTS, tekrar çalıştırmak güvenli)
  const sema = await readFile(path.join(kok, "sema.sql"), "utf8");
  await (istemci.exec ? istemci.exec(sema) : istemci.query(sema));
}

/** Parametreli sorgu. Değerler $1, $2… ile gönderilir; SQL injection'a karşı güvenli. */
export async function query(sql, degerler = []) {
  const sonuc = await istemci.query(sql, degerler);
  return sonuc.rows;
}

/** Tek satır döndüren sorgular için kısayol. */
export async function tek(sql, degerler = []) {
  return (await query(sql, degerler))[0];
}

export async function kapat() {
  await (istemci.end ? istemci.end() : istemci.close());
}