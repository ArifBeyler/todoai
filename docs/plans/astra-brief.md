# Astra (ChatGPT) için planlama notu

Rol dağılımı: Astra planlar ve danışmanlık yapar, Claude (Opus 5.5) kodu yazar, Fable 5.2 inceler.

## Senden istenen

1. `docs/plans/backend-plan.md` dosyasını baştan sona oku. Sonundaki "Review … accepted changes" bölümü kabul edilmiş değişiklikleri içerir ve planın önceki kısımlarının üzerine geçer.
2. Kodu değiştirme. Görüşlerini yalnızca `docs/plans/astra-notes.md` dosyasına yaz. Claude aynı klasörde çalışıyor; aynı dosyalara aynı anda dokunmayalım.
3. Notunda şu başlıklar olsun:
   - **Dilim sırası:** 9 dilim doğru sırada mı, 2 telefonluk pilot için neler atlanabilir?
   - **Keşfet algoritması:** `discover_feed` puanlaması (mesafe, tazelik, ortak arkadaş, engel/şikâyet) için daha iyi bir öneri var mı?
   - **Konum gizliliği:** geohash hücre ve jitter yaklaşımı ev konumunu sızdırır mı?
   - **Eksik riskler:** App Store, yaş, moderasyon, maliyet.
   - **Kesin önerin:** her başlık için tek bir karar.

## Değişmeyecek ürün kuralları

- Gerçek fotoğraf yalnızca partnere gider. Herkese açık her şey piksel kalır.
- Karelere beğeni veya yorum yok. Etkileşim Snapchat tarzında, yargısız.
- Ücretli işlemler (Supabase projesi, fal) sahibinin onayı olmadan yapılmaz.
