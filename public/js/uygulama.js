/*
 * ÖZDEMİR CAFE — SAYFA DAVRANIŞI
 * Menü ve vitrin artık sunucuda veritabanından çiziliyor (views/site/index.ejs).
 * Bu dosya sadece etkileşimleri yönetir:
 * 1) Canlı açık/kapalı durumu   2) Menüde arama
 * 3) Kategori takibi            4) Fotoğraf büyüteci
 * 5) Rezervasyon formu ön kontrolü
 */
(() => {
  "use strict";
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const kacis = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const saatYaz = (s) => s.replace(":", ".");

  // Çalışma saatleri sunucudan <body data-acilis data-kapanis> ile gelir (yönetim panelinden değişir)
  const SAATLER = { acilis: document.body.dataset.acilis, kapanis: document.body.dataset.kapanis };
  $("#yil").textContent = new Date().getFullYear();

  /* ---------- 1) Canlı açık/kapalı ----------
   * Ziyaretçi hangi ülkede olursa olsun saat Türkiye saatine göre hesaplanır. */
  const istanbulDakika = () => {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
    const al = (t) => Number(p.find((x) => x.type === t).value);
    return al("hour") * 60 + al("minute");
  };
  const dakika = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };

  function durumGuncelle() {
    const simdi = istanbulDakika();
    const ac = dakika(SAATLER.acilis), kapa = dakika(SAATLER.kapanis);
    let durum, metin;
    if (simdi >= ac && simdi < kapa) {
      const kalan = kapa - simdi;
      if (kalan <= 60) { durum = "yakinda"; metin = `Kapanmak üzere · ${kalan} dk`; }
      else { durum = "acik"; metin = `Şu an açık · Kapanış ${saatYaz(SAATLER.kapanis)}`; }
    } else {
      durum = "kapali";
      metin = simdi < ac ? `Şu an kapalı · Açılış ${saatYaz(SAATLER.acilis)}` : `Şu an kapalı · Yarın ${saatYaz(SAATLER.acilis)}`;
    }
    $$("[data-durum]").forEach((el) => { el.dataset.durum = durum; $(".durum-metin", el).textContent = metin; });
  }
  durumGuncelle();
  setInterval(durumGuncelle, 30_000);

  /* ---------- 2) Arama ----------
   * Türkçe karakterler sadeleştirilir: "cay" → "Çay", "sutlu" → "Sütlü" bulunur. */
  const sadele = (s) => s.toLocaleLowerCase("tr").replace(/[çğıöşü]/g, (c) => ({ ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" })[c]);

  const aramaKutusu = $("#menu-ara");
  aramaKutusu.addEventListener("input", () => {
    const aranan = sadele(aramaKutusu.value.trim());
    let toplam = 0;
    $$(".kategori").forEach((kat) => {
      let bulunan = 0;
      $$(".urun", kat).forEach((li) => {
        const ad = li.dataset.ad, s = sadele(ad), yer = aranan ? s.indexOf(aranan) : -1;
        const eslesti = !aranan || yer > -1;
        li.hidden = !eslesti;
        const adEl = $(".urun-ad", li);
        adEl.innerHTML = yer > -1 && s.length === ad.length
          ? kacis(ad.slice(0, yer)) + "<mark>" + kacis(ad.slice(yer, yer + aranan.length)) + "</mark>" + kacis(ad.slice(yer + aranan.length))
          : kacis(ad);
        if (eslesti) bulunan++;
      });
      kat.hidden = bulunan === 0;
      $(`.cip[data-kat="${kat.id.slice(2)}"]`).hidden = bulunan === 0;
      toplam += bulunan;
    });
    $("#sonuc-yok").hidden = toplam > 0;
  });

  /* ---------- 3) Kaydırdıkça aktif kategori ---------- */
  /* Aktif kategori, yapışkan arama çubuğunun hemen altına gelen bölümdür; çipe tıklanınca
   * kaydırma süresince tıklanan çip kilitli kalır (aradan geçen kategoriler seçilmez). */
  const cipler = $("#cipler");
  let pay = 0, aktifSlug = null, kilit = null, kilitSure = 0;

  const aktifYap = (slug) => {
    if (!slug || slug === aktifSlug) return;
    aktifSlug = slug;
    $$(".cip", cipler).forEach((c) => c.removeAttribute("aria-current"));
    const cip = $(`.cip[data-kat="${slug}"]`, cipler);
    cip.setAttribute("aria-current", "true");
    cipler.scrollTo({ left: cip.offsetLeft - cipler.clientWidth / 2 + cip.clientWidth / 2, behavior: "smooth" });
  };

  const kaydirmaTakip = () => {
    if (kilit) return;
    const gorunen = $$(".kategori").filter((k) => !k.hidden);
    if (!gorunen.length) return;
    // Sayfanın sonuna gelindiyse son kategori aktif (kısa son bölümler üste çıkamaz)
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) {
      const menuAlt = $("#menu-icerik").getBoundingClientRect().bottom;
      if (menuAlt <= innerHeight) return aktifYap(gorunen.at(-1).id.slice(2));
    }
    let secili = gorunen[0];
    for (const k of gorunen) if (k.getBoundingClientRect().top <= pay + 8) secili = k;
    aktifYap(secili.id.slice(2));
  };

  cipler.addEventListener("click", (e) => {
    const cip = e.target.closest(".cip");
    if (!cip) return;
    aktifYap(cip.dataset.kat);
    kilit = cip.dataset.kat;
    clearTimeout(kilitSure);
    kilitSure = setTimeout(() => (kilit = null), 1200); // scrollend desteklemeyen tarayıcılar için
  });
  addEventListener("scrollend", () => { if (kilit) { kilit = null; clearTimeout(kilitSure); } });
  addEventListener("scroll", kaydirmaTakip, { passive: true });
  aramaKutusu.addEventListener("input", kaydirmaTakip);

  // Kategoriye tıklayınca yapışkan arama çubuğunun altında kalmaması için kaydırma payı
  const payAyarla = () => {
    pay = $(".ust").offsetHeight + $(".menu-arac").offsetHeight + 12;
    $$(".kategori").forEach((k) => (k.style.scrollMarginTop = `${pay}px`));
    kaydirmaTakip();
  };
  payAyarla();
  addEventListener("resize", payAyarla);

  /* ---------- 4) Fotoğraf büyüteci ---------- */
  const dlg = $("#buyutec"), dImg = $("img", dlg);
  const sol = $(".buyutec-ok.sol", dlg), sag = $(".buyutec-ok.sag", dlg);
  let liste = [], sira = 0;

  const goster = () => {
    const b = liste[sira];
    dImg.src = b.dataset.buyut;
    dImg.alt = b.dataset.baslik;
    $(".buyutec-baslik", dlg).textContent = b.dataset.baslik;
    $(".buyutec-sayac", dlg).textContent = liste.length > 1 ? `${sira + 1} / ${liste.length}` : "";
    sol.hidden = sag.hidden = liste.length < 2;
  };
  const kaydir = (yon) => { sira = (sira + yon + liste.length) % liste.length; goster(); };

  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-buyut]");
    if (!b) return;
    liste = $$(`[data-buyut][data-grup="${b.dataset.grup}"]`);
    sira = liste.indexOf(b);
    goster();
    dlg.showModal();
  });
  $(".buyutec-kapat", dlg).addEventListener("click", () => dlg.close());
  sol.addEventListener("click", () => kaydir(-1));
  sag.addEventListener("click", () => kaydir(1));
  dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.tagName === "FIGURE") dlg.close(); });
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") kaydir(-1);
    if (e.key === "ArrowRight") kaydir(1);
  });
  // Telefonda parmakla kaydırma
  let basX = null;
  dlg.addEventListener("pointerdown", (e) => (basX = e.clientX));
  dlg.addEventListener("pointerup", (e) => {
    if (basX === null || liste.length < 2) return;
    const fark = e.clientX - basX;
    if (Math.abs(fark) > 50) kaydir(fark < 0 ? 1 : -1);
    basX = null;
  });

  /* ---------- 5) Rezervasyon formu ön kontrolü ----------
   * Tarayıcının kendi kurallarıyla (required, min, max, pattern) form gönderilmeden
   * önce uyarır. Asıl doğrulama yine sunucuda yapılır (src/dogrulama.js). */
  const MESAJ = {
    ad_soyad: "Adınızı ve soyadınızı yazın.",
    telefon: "Geçerli bir cep telefonu girin (ör. 0532 123 45 67).",
    tarih: "60 gün içinde bir tarih seçin.",
    saat: "Çalışma saatlerimiz içinde bir saat seçin.",
    kisi: "1 ile 40 arasında bir kişi sayısı girin.",
    notlar: "Not en fazla 300 karakter olabilir.",
  };
  const hataYaz = (alan) => {
    const kutu = alan.closest(".alan");
    const eski = $(".alan-hata", kutu);
    if (eski) kutu.removeChild(eski);
    if (alan.validity.valid) { alan.removeAttribute("aria-invalid"); return true; }
    const p = document.createElement("p");
    p.className = "alan-hata";
    p.id = `h-${alan.name}`;
    p.textContent = MESAJ[alan.name] ?? alan.validationMessage;
    kutu.append(p);
    alan.setAttribute("aria-invalid", "true");
    alan.setAttribute("aria-describedby", p.id);
    return false;
  };
  $$("form[data-dogrula]").forEach((form) => {
    const alanlar = $$(".alan input, .alan textarea, .alan select", form);
    form.addEventListener("submit", (e) => {
      const gecersiz = alanlar.filter((a) => !hataYaz(a));
      if (gecersiz.length) { e.preventDefault(); gecersiz[0].focus(); return; }
      const btn = $("[type=submit]", form);
      btn.disabled = true; // çift tıklamayla iki kayıt oluşmasın
      btn.textContent = "Gönderiliyor…";
    });
    // Hatalı alan düzeltildikçe mesaj kaybolsun
    alanlar.forEach((a) => a.addEventListener("input", () => { if (a.getAttribute("aria-invalid")) hataYaz(a); }));

    // Bugün seçiliyse geçmiş ve 30 dakikadan yakın saatler kapatılır (sunucudaki kuralla aynı)
    const tarih = $("#r-tarih", form), saat = $("#r-saat", form);
    if (tarih && saat) {
      const saatleriGuncelle = () => {
        const bugun = tarih.min && tarih.value === tarih.min;
        const sinir = istanbulDakika() + 30;
        $$("option", saat).forEach((o) => { if (o.value) o.disabled = bugun && dakika(o.value) <= sinir; });
        if (saat.selectedOptions[0]?.disabled) saat.value = "";
      };
      tarih.addEventListener("change", saatleriGuncelle);
      tarih.addEventListener("input", saatleriGuncelle);
      saatleriGuncelle();
    }
  });
})();