# Resimce

Resimce (emoji) içeren Türkçe cümleleri resimcesiz, düz Türkçeye çevirmeyi amaçlayan TÜBİTAK 2204-A lise projesinin sitesi.

Proje geliştirme aşamasındadır. Sözlük, yapay zekâ çevirisi, Yöntem ve Kaynakça sayfaları hazırdır. Projenin iki modeli vardır: büyük model (BERTurk) `model-server/` ile ev sunucusunda, küçük model (ELECTRA) tarayıcıda çalışır. Yalnızca resimceden oluşan mesajların cümlesini `writer-server/` içindeki deneysel üçüncü model (VBART) yazar. Eğitimde görmedikleri 878 örnekte yapay zekâ etiketleriyle uyumları %92,1 ve %90,4’tür.

## Kurulum

```sh
pnpm install
pnpm dev
```

Ortam değişkenlerinin adları `.env.example` dosyasındadır. Değerleri `.env.local` dosyasına yazın; bu dosya Git'e eklenmez.

## Komutlar

| Komut | İşlev |
| --- | --- |
| `pnpm dev` | Geliştirme sunucusunu açar |
| `pnpm build` | Üretim derlemesini alır |
| `pnpm start` | Üretim derlemesini çalıştırır |
| `pnpm typecheck` | Rota tiplerini üretir ve TypeScript denetimi yapar |
| `pnpm test` | Node test çalıştırıcısını başlatır |

## Yapı

- `src/lib/contracts.ts`: Sözlük, çeviri ve kaynakça bölümlerinin ortak veri tipleri.
- `src/components/site-header.tsx`: Üst menü. Yeni sayfa hazır olduğunda `navItems` listesine eklenir.
- `src/app/globals.css`: Renk ve yazı tipi değişkenleri.
