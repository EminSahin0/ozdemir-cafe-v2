/*
 * BASİT İSTEK SINIRLAYICI
 * Aynı IP adresinden belirli süre içinde çok fazla deneme gelirse durdurur.
 * Giriş sayfasında şifre denemeye, rezervasyon formunda spam'e karşı kullanılır.
 * Sayaçlar bellekte tutulur; sunucu yeniden başlarsa sıfırlanır (bu ölçek için yeterli).
 */
export function sinirlayici({ adet, dakika }) {
  const kayitlar = new Map(); // ip → [zaman damgaları]
  const sure = dakika * 60_000;

  return {
    /** Bu IP sınırı aştı mı? */
    asildiMi(ip) {
      const simdi = Date.now();
      const liste = (kayitlar.get(ip) ?? []).filter((t) => simdi - t < sure);
      kayitlar.set(ip, liste);
      return liste.length >= adet;
    },
    kaydet(ip) {
      kayitlar.set(ip, [...(kayitlar.get(ip) ?? []), Date.now()]);
      if (kayitlar.size > 5000) kayitlar.clear(); // bellek şişmesin
    },
    sifirla(ip) {
      kayitlar.delete(ip);
    },
  };
}