# Supabase

## Migration adları

Migration'lar elle numaralanır: `YYYYMMDD_kisa_ad.sql`. Önek takvim günü değil, sıra numarasıdır. 2026-12-09'dan itibaren önekler bugünün tarihinin ilerisine geçti; bu bilinçli.

- Yeni migration her zaman en son dosyanın önekinden bir gün sonrasını alır (ör. son `20270115` ise yenisi `20270116`).
- `supabase migration new` kullanma: bugünün saatiyle ad üretir ve dosyayı mevcut geçmişin önüne koyar.
- Uygulanmış bir migration'ın adı veya içeriği değişmez. Düzeltme yeni bir migration'dır.
- Her önek bir kez kullanılır. Bir migration'ın testi aynı önekle `supabase/tests/` altına gider.

`npm run check:migrations` bu kuralları denetler; CI, yeni eklenen bir migration'ın eskilerin önüne düşmesini de reddeder.

## Push gönderim adresi

Veritabanı `dispatch-notifications` fonksiyonunu Vault'taki `crushdot_dispatch_url` adresinden çağırır (`20270115_dispatch_url.sql`). Canlı projede bu değer ilk çalıştırmada canlı adresle dolar. Bir dal veya yerel veritabanında kendi adresini yaz ya da sırrı sil; silinirse bildirimler kuyrukta bekler, hiçbir yere gönderilmez.

## SQL testleri

Her dosya tek bir işlemdir ve `ROLLBACK` ile biter. Yalnız yerel veya dal veritabanında çalıştır, canlıda asla:

```sh
supabase start
DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npm run test:sql
```

CI aynı testleri her push'ta geçici bir yerel Supabase üzerinde çalıştırır.
