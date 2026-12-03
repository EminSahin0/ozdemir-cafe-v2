create table if not exists kategoriler (
    id serial primary key,
    slug text not null unique, --sd

    ad text not null,
    sira integer not null default 0 --menüde görünme sırası 

);

create table if not exists urunler (
    id serial primary key,
    kategori_id integer not null references 
    kategoriler(id) on delete restrict,
    ad text not null,
    fiyat integer not null check (fiyat >=0),
    foto 
    text,
    vitrin_aciklama
    text,
    aktif boolean not null default true,
    sira integer not null default 0,
    guncellendi timestamptz not null default now()
);

create table if not exists rezervasyonlar (
    id serial primary key,
    ad_soyad text not null,
    telefon text not null, --0 olamdan
    tarih date not null,
    saat time not null,
    kisi integer not null check (kisi between 1 and 40),
    notlar text,
    durum text not null default 'bekliyor'
            check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
    olusturuldu timestamptz not null default now()        

);

create index if not exists rezervasyonlar_tarih on rezervasyonlar(tarih,saat);

create table if not exists ayarlar (
    anahtar text primary key,
    deger text not null
);

create table if not exists yoneticiler (
    id serial primary key,
    kullanici text not null unique,
    sifre_hash text not null --düz şifre saklanamazszx
);