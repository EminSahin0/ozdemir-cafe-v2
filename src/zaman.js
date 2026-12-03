const BOLGE = "Europe/Istanbul";

/** Bugünden `gun` gün sonrasının tarihi, "YYYY-MM-DD" (Türkiye saatiyle). */
export function istanbulTarih(gun = 0) {
  const t = new Date(Date.now() + gun * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: BOLGE, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
}

/** Günün başından bu yana geçen dakika (Türkiye saatiyle). */
export function istanbulDakika() {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: BOLGE, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
  const al = (t) => Number(p.find((x) => x.type === t).value);
  return al("hour") * 60 + al("minute");
}

/** "08:30" → 510 */
export function dakika(s) {
  const [h, m] = s.split(":").map(Number);
  return h * 60 + m;
}

/** "2026-11-20" → "20 Kasım 2026, Cuma" */
export function tarihYaz(s, { gun = true } = {}) {
  const [y, a, g] = s.split("-").map(Number);
  return new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", year: "numeric", ...(gun && { weekday: "long" }), timeZone: "UTC" })
    .format(new Date(Date.UTC(y, a - 1, g)));
}