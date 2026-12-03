# Özdemir Cafe v2
 Menü yönetim panelinden güncellenir, müşteriler online masa rezervasyonu yapabilir.

**GitHub:** https://github.com/EminSahin0/ozdemir-cafe-v2
**Canlı site:** https://ozdemir-cafe.onrender.com
**Müşteri brief'i:** [docs/bief.md](docs/bief.md)
**Brief kanıtı (e-posta):** [docs/brief-kanit/mail.png](docs/brief-kanit/mail.png)

## Kullanılan Teknolojiler

- Node.js + Express 5
- EJS (sunucu tarafı şablonlar)
- PostgreSQL (canlıda Neon, bilgisayarda PGlite)
- Render (yayın)

## Gereksinimler

- Node.js 20.12 veya üstü
- npm

Veritabanı kurmaya gerek yoktur. Bilgisayarda çalışırken proje kendi içinde PGlite kullanır.

## Kurulum

```
git clone https://github.com/EminSahin0/ozdemir-cafe-v2.git
cd ozdemir-cafe-v2
npm install
copy .env.example .env
```

`.env` dosyasındaki değişkenler:

| Değişken | Açıklama 
| DATABASE_URL | Neon veritabanı adresi. Boş bırakılırsa bilgisayarda PGlite kullanılır 
| SESSION_SECRET | Oturum çerezi için gizli anahtar 
| ADMIN_KULLANICI | İlk yönetici kullanıcı adı 
| ADMIN_SIFRE | İlk yönetici şifresi 
| SITE_URL | Sitenin canlı adresi 
| PORT | Sunucu portu (varsayılan 3000) 

`SESSION_SECRET` üretmek için:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Çalıştırma

```
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini açın.

- `npm run dev` → geliştirme modu (dosya değişince otomatik yeniden başlar)
- `npm start` → normal çalıştırma
- `npm test` → testleri çalıştırır

## Yönetim Paneli

`http://localhost:3000/yonetim` adresinden girilir. `.env` içinde yönetici bilgisi verilmezse geliştirme ortamında `admin` / `gelistirme` hesabı otomatik oluşturulur.

## Klasör Yapısı

- `src/` → sunucu kodu (giriş dosyası: `sunucu.js`)
- `views/` → EJS sayfa şablonları
- `public/` → CSS ve resimler
- `test/` → testler