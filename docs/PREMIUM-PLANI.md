# DayFrame Pro: premium planı

*2 Aralık 2026 · karar taslağı. Kodda karşılığı `src/premium/plan.ts`. Sayılar değişirse ikisi birlikte güncellenmeli.*

## 1. Özet (karar için)

| Konu | Öneri |
|---|---|
| Fiyatlar | **Haftalık 99,99 TL** (deneme yok) · **Aylık 299,99 TL** · **Yıllık 2.499,99 TL** (aylık 208 TL, %31 tasarruf, **3 gün ücretsiz deneme**) |
| Pro'nun ana kancası | 3 saniyelik, sonsuz dönen **hareketli piksel kare**: günde 2, ayda 10 |
| Pro limitleri | Fotoğraf dönüşümü günde 3 / ayda 20 · AI hızlı ekleme günde 20 / ayda 100 · karakter yenileme ayda 5 · hikâye 48 sa · sınırsız arşiv |
| Ücretsiz limitler | Fotoğraf dönüşümü günde 1 / ayda 2 · hareketli kare yok (yalnızca onboarding'de 1 tane hediye) · AI hızlı ekleme ayda 5 (sonrası cihaz içi ayrıştırıcı) · hikâye 24 sa · arşiv 30 gün |
| Ekonomi | Tipik Pro kullanıcısı ayda ≈ **2,15 $** maliyet çıkarır. Ödeyen başına katkı (karışık plan) ≈ **1,89 $/ay**. **Başabaş için MAU'nun ≈ %4,3'ü ödeyen olmalı.** |
| En büyük risk | Ücretsiz kullanıcının fotoğraf dönüşümü maliyeti ve görsel modelinin gerçek birim fiyatı (bkz. §7). Bunlar netleşmeden ücretsiz limitleri gevşetme. |

## 2. Varsayımlar

Bunların hepsi açık varsayımdır. Bir tanesi değişirse §5'teki tablo yeniden hesaplanmalı; formül §5'in sonunda.

| Kalem | Değer | Kaynak / not |
|---|---|---|
| Foto → piksel (fal `google/nano-banana-2.1/edit`, 1K, PNG) | **0,08 $ / görsel (varsayım)** | fal fiyat API'si bu uç nokta için yalnızca "1 USD / unit" döndürdü; birim belirsiz. Panelden doğrulanmalı. |
| Hareketli kare (fal `minimax/h3-max-turbo/image-to-video`) | 0,025 $/sn × 3 sn (+0,7 sn taşma) ≈ **0,09 $** | fal fiyat API'si, 2 Ara 2026 |
| Alternatif video: `alibaba/wan-3.0/image-to-video` | 0,05 $/sn, en az 2 sn → 3 sn ≈ 0,15 $ | fal fiyat API'si |
| Alternatif video: `fal-ai/kling-video/v2.5-turbo/pro/image-to-video` | 0,07 $/sn, en az 5 sn → 0,35 $ | fal fiyat API'si (p50 gecikme ≈ 145 sn) |
| Pahalı referanslar: Kling v3 standard / Veo 3.1 fast / Kling 4 | 0,14 / 0,15 / 0,157 $/sn | fal fiyat API'si; bu iş için gereksiz |
| Yeniden deneme / başarısız üretim payı | Üretim maliyetine **+%30** | Kullanıcılar beğenmedikleri sonucu yeniden üretir. Güvenlik filtresine takılan işlerin ücretlenip ücretlenmediği doğrulanmadı. |
| Claude hızlı ekleme (`parse-todo`) | 900 girdi + 250 çıktı token, 4 $ / 20 $ / M → 0,0086 $. **Sistem istemi önbelleklenirse ≈ 0,0057 $** | Modelde 0,0057 $ kullanıldı (önbellek okuması 0,1× varsayımı) |
| Altyapı | Supabase Pro 10 $/ay + Apple geliştirici 99 $/yıl ≈ **18,25 $/ay sabit**. Değişken depolama ve trafik: ücretsiz kullanıcı 0,01–0,02 $, Pro kullanıcı 0,04–0,12 $/ay | Video dosyaları küçük tutulursa (§4) |
| Apple payı | %15 (Small Business Program'a **kayıt şart**) | |
| KDV | Fiyata %20 KDV dahil | Net = fiyat ÷ 1,20 × 0,85 = fiyatın **%70,8'i** |
| Kur | **48 TL / USD** | Aralık 2026 varsayımı. Yıllık fiyat 12 ay sabit kalır; maliyetler dolar cinsinden. |
| Plan karışımı (ödeyenler) | %60 yıllık · %30 aylık · %10 haftalık | Sektör tipik dağılımı, doğrulanmadı |
| Kullanım dağılımı | Pro: %30 hafif · %60 tipik · %10 ağır. Ücretsiz: %50 / %40 / %10 | |

## 3. Ücretsiz ve Pro karşılaştırması

| Özellik | Ücretsiz | Pro | Birim maliyet | `LIMITS` anahtarı |
|---|---|---|---|---|
| Görevden kare (cihazda çizilir) | Sınırsız | Sınırsız | ≈0 | |
| Foto → piksel kare | Günde 1, **ayda 2** | Günde 3, **ayda 20** | ≈0,104 $ (yeniden deneme dahil) | `photoConversions*` |
| **Hareketli kare (3 sn döngü)** | Yok. Onboarding'de karakterine 1 hediye | Günde 2, **ayda 10**; yeniden üretim de sayılır | ≈0,117 $ | `motionPhotos*` |
| AI hızlı ekleme (Claude) | Günde 1, ayda 5; sonrası cihaz içi ayrıştırıcı | Günde 20, ayda 100; sonrası cihaz içi | ≈0,006 $ | `aiParses*` |
| Karakter yeniden oluşturma | İlk oluşturma ücretsiz, sonra ayda 1 | Ayda 5 | ≈0,104 $ | `characterRedosPerMonth` |
| Hikâye süresi | 24 sa | 48 sa | ≈0 | `storyLengthHours` |
| Arşiv | 30 gün | Sınırsız | depolama | `archiveDays` |
| Harita, widget, Keşfet, soru kartları | Var | Var | ≈0 | |

İlkeler:

- Ücretsiz katmanın sosyal döngüsü bozulmamalı: kare paylaşmak, arkadaş, harita ve widget herkese açık kalır.
- Pro **paraya mal olan** işleri genişletir.
- Bir limit dolduğunda kullanıcı engellenmez. Hızlı ekleme sessizce cihaz içi ayrıştırıcıya düşer. Fotoğraf ve hareket için "yarın yenilenir · Pro ile günde 3" mesajı gösterilir.

## 4. Hareketli kare özelliği (spesifikasyon)

**Ne:** Kullanıcının mevcut bir piksel karesi (foto dönüşümü, görev karesi veya karakter), kesintisiz dönen 3 saniyelik kısa bir animasyona çevrilir. Saç kıpırdar, buhar tüter, yapraklar sallanır, ışık titrer. Kamera sabit kalır.

| Parametre | Değer |
|---|---|
| Kaynak | **Yalnızca piksel sanatı.** Ham fotoğraf video modeline hiçbir zaman gönderilmez. İstemci kare kimliği gönderir; sunucu piksel görselin depodaki URL'sini kendisi çözer. |
| Model | `minimax/h3-max-turbo/image-to-video`, `resolution: "768P"`, `duration: 3`, `image_url` ve `end_image_url` **aynı kare** (kusursuz döngü), `prompt_expansion_mode: "disabled"`. Ses yok; varsa atılır. |
| İstem (sabit, sunucuda) | "Fixed camera, seamless looping subtle ambient motion of this pixel art scene; keep every pixel-art detail, palette and outlines; no camera move, no new objects, no text." |
| Süre / döngü | 3 sn çıktı, istemcide `isLooping`, sessiz, otomatik oynatma yalnızca görünür olduğunda |
| Teslim | Çıktı en yakın komşu ölçekleme ile **yerel piksel çözünürlüğüne (≈384 px) küçültülür**, H.264 veya animasyonlu WebP (≈150–300 KB) olarak Supabase Storage + CDN'e yazılır. İstemci nearest-neighbour ile büyütür. Trafik ≈10× azalır. Kaynak MP4 saklanmaz. |
| Kota | Pro günde 2, ayda 10. Deneme süresince toplam 2. Yeniden üretim kotadan düşer. Hata **(fal 5xx veya boş çıktı) kotadan düşmez.** |
| Gecikme | Kuyrukta asenkron çalışır (`fal queue` + webhook). Kart "canlanıyor…" iskeleti gösterir, bitince bildirim gelir. Beklenen süre doğrulanmadı (H3 Turbo için p50 verisi yok). |
| Yedek planlar | (1) fal hata verirse 1 otomatik yeniden deneme, sonra `alibaba/wan-3.0/image-to-video` (2 sn, `audio:false`). (2) O da düşerse **cihaz içi "nefes" efekti**: paywall kahramanındaki gibi hafif yakınlaşma ve kaydırma, ücretsiz, "HAREKETLİ (önizleme)" etiketiyle. (3) Güvenlik filtresine takılırsa kota iade edilir ve "Bu kare canlandırılamadı" gösterilir. |
| Gizlilik | Ham foto zaten `stylize-photo` içinde saklanmıyor; bu sınır korunur. Video modeli yalnızca piksel görseli görür. Hikâye ve gönderi kaldırılınca video dosyası da silinir. fal'a `sync_mode:false` ile gider, çıktı bizim depoya taşınınca fal URL'si kullanılmaz. |
| Rozet | Akışta lime "HAREKETLİ" çipi (`frame.accent`). Ücretsiz kullanıcı hareketli kareleri **izleyebilir**, üretemez. Bu, paywall'a giden doğal yoldur. |

## 5. Birim ekonomisi (aktif kullanıcı başına, aylık, USD)

Birim maliyetler (%30 yeniden deneme dahil): foto 0,104 $ · hareket 0,117 $ · AI ayrıştırma 0,0057 $.

**Ücretsiz kullanıcı**

| Profil | Kullanım / ay | Maliyet |
|---|---|---|
| Hafif | 0,2 foto, 1 AI | 0,04 $ |
| Tipik | 0,7 foto, 3 AI | 0,11 $ |
| Ağır (tavan) | 2 foto, 5 AI | 0,26 $ |
| **Karışık** | | **0,086 $** |

Ayrıca kurulum başına bir defalık edinme maliyeti var: karakter dönüşümü + 1 hediye hareketli kare ≈ **0,22 $**. Bu, aylık maliyete değil pazarlama bütçesine yazılır.

**Pro kullanıcı**

| Profil | Kullanım / ay | Maliyet |
|---|---|---|
| Hafif | 4 foto, 2 hareket, 20 AI | 0,80 $ |
| Tipik | 10 foto, 6 hareket, 60 AI | 2,15 $ |
| Ağır (tavan) | 20 foto, 10 hareket, 100 AI | 3,94 $ |
| **Karışık** | | **1,92 $** |

**Önerilen fiyatlarda net gelir ve brüt marj**

| Plan | Fiyat | Net (Apple + KDV sonrası) | Aylık net $ | Marj (hafif / tipik / ağır) |
|---|---|---|---|---|
| Haftalık | 99,99 TL | 70,83 TL / hafta | 6,39 $ | %87 / %66 / %38 |
| Aylık | 299,99 TL | 212,49 TL | 4,43 $ | %82 / %52 / %11 |
| Yıllık | 2.499,99 TL | 1.770,83 TL / yıl | 3,07 $ | %74 / %30 / **−%28** |

**Başabaş noktası**

- Karışık plan geliri 3,81 $ eksi Pro maliyeti 1,92 $ eder; ödeyen başına katkı **1,89 $/ay**.
- Her ücretsiz MAU 0,086 $ maliyet getirir. Buna göre başabaş için **MAU'nun %4,3'ü ödeyen** olmalı. Bu oran 18,25 $ sabit gider hariç.

| MAU | %2 ödeyen | %4 ödeyen | %6 ödeyen |
|---|---|---|---|
| 2.000 | −111 $ | −32 $ | +47 $ |
| 10.000 | −482 $ | −87 $ | +308 $ |
| 50.000 | −2.338 $ | −363 $ | +1.613 $ |

**Duyarlılık**

- Foto dönüşümü gerçekte 0,15 $ ise tipik Pro maliyeti ≈ 3,06 $'a, başabaş oranı ≈ %8–10'a çıkar. Bu durumda ücretsiz katmanda ayda 1 foto ve Pro'da ayda 15 foto önerilir.
- Kur 55 TL olursa yıllık net 2,68 $'a düşer; fiyatlar çeyrekte bir gözden geçirilmeli.
- Formül: maliyet = foto × 0,104 + hareket × 0,117 + AI × 0,0057 + altyapı. Net gelir = fiyat ÷ 1,20 × 0,85 ÷ 48. Başabaş payı = r ÷ (1 + r); burada r = ücretsiz karışık maliyet ÷ ödeyen katkısı.

**Neden bu fiyatlar ve neden "daha ucuz yıllık" değil?**

- Eleştirmen ajan 249,99 TL aylık / 1.999,99 TL yıllık önerdi (%33–44 indirim, daha güçlü çapa).
- Aynı maliyetlerle bu fiyatlarda yıllık tipik marj %13'e, başabaş oranı %6,2'ye çıkıyor.
- Video ve görsel maliyetleri dolar cinsinden olduğundan, **yıllık indirimi %31'de tuttuk.** Çapayı fiyattan değil "aylık 208 TL" etiketi ve deneme ile kuruyoruz.
- Maliyet doğrulanıp foto birim fiyatı ≤0,05 $ çıkarsa yıllık 1.999,99 TL'ye inmek mantıklı olur (A/B testi ile).
- Fiyat noktalarının Apple'ın TRY fiyat basamaklarında bulunduğu **App Store Connect'te doğrulanmalı.**

## 6. Deneme stratejisi

- **Yalnızca yıllık planda 3 gün ücretsiz deneme.** Haftalık ve aylık planlarda deneme yok.
- Gerekçe:
  - 7 günlük deneme, dönüşmeyen kullanıcıya fazla üretim yaptırır.
  - Yaklaşık %35 deneme → ödeme oranında, edinilen her yıllık ödeyene ≈3,7 $ deneme maliyeti düşer. Bu, bir aydan fazla gelir eder.
- Deneme süresince limitler (`TRIAL_CAPS`): toplam 3 foto, 2 hareketli kare. Deneme başına en fazla ≈0,60 $.
- Apple denemeyi Apple ID'ye bağlar; yeniden kurulumla sıfırlanmaz.
- Kancayı paywall'dan **önce** göster: onboarding'de karakterin oluşunca 1 hareketli versiyonu hediye edilir (≈0,12 $). "Bunu her gün yapabilirsin" mesajı paywall'a götürür.
- **Uygulama durumu:**
  - `useSessionStore` içinde `TRIAL_DAYS = 7` hâlâ duruyor (bu dosya bu çalışmanın kapsamı dışında).
  - Paywall metni deneme süresini store'dan okur, yani şu an "7 gün" yazar.
  - 3 güne geçiş store sahibi tarafından tek satırla yapılmalı. Önerilen değer `RECOMMENDED_TRIAL_DAYS = 3`.

## 7. Maliyet korumaları

1. **Sunucu tarafı kota (zorunlu):**
   - Supabase tablosu `usage_counters(user_id, action, day, count)` ve atomik bir `consume_quota(action)` RPC'si eklenir.
   - Bu RPC `stylize-photo`, yeni `animate-frame` ve `parse-todo` içinde fal veya Anthropic çağrısından **önce** çalışır; hata durumunda kota iade edilir.
   - İstemci sayacı (`dayframe-usage`) yalnızca arayüz içindir.
2. **Pro doğrulaması sunucuda:**
   - `isPremium` istemciden okunmaz. RevenueCat webhook → `entitlements` tablosu.
   - Şu an `useRevenueCat` sahte (satın alma her zaman başarılı); canlıya çıkmadan önce gerçek RevenueCat SDK'sı bağlanmalı.
3. **Hız sınırı:**
   - Kullanıcı başına dakikada en fazla 3 üretim ve en fazla 1 eşzamanlı video işi.
   - Proje genelinde günlük fal harcama tavanı (ör. 50 $). Aşılırsa video yedek "nefes" efektine düşer ve uyarı gider.
4. **Önbellek:**
   - Aynı kare + aynı stil sürümü (`PIXEL_STYLE_VERSION`) için video hash'lenir; tekrar istekte yeniden üretilmez.
   - `parse-todo` sistem istemi önbelleklenir.
   - Basit tek satırlık girdiler zaten cihazda ayrıştırılır; Claude yalnızca çok öğeli veya belirsiz cümlelerde çağrılır.
5. **Kötüye kullanım:**
   - Ücretsiz kotalar Supabase hesabına bağlı olduğundan yeni anonim hesap kotayı sıfırlar.
   - Ücretsiz kota için **DeviceCheck / App Attest** ile cihaz başına sayaç tutulmalı.
6. **Trafik:** Videolar düşük çözünürlüklü ve CDN'de tutulur. Otomatik oynatma yalnızca görünürken ve düşük veri modunda kapalı (§4).

## 8. Riskler ve açık sorular

- **nano-banana-2.1 gerçek fiyatı:** API birimi belirsiz. 0,08 $ varsayımı bütün tabloyu belirliyor. fal panelinden 10 gerçek çağrının faturası kontrol edilmeli.
- **H3 Max Turbo'nun piksel sanatına sadakati:** Video modelleri pikselleri bulanıklaştırabilir. Üretim öncesi 20 örnekle kalite testi yapılmalı (paralı üretim, sahibin onayı gerekir). Kötü çıkarsa piksel ızgarasına yeniden kuantalama (sunucuda ffmpeg ile en yakın komşu ölçekleme + palet) gerekir.
- **Türkiye'de dönüşüm oranı:** Başabaş için %4,3 gerekiyor; freemium'da bu yüksek bir hedef. Plan B: ücretsiz foto dönüşümünü haftalık görev serisiyle kazanılan hakka bağlamak ("5 gün görev tamamla → 1 foto").
- **Claude modeli:** Hızlı ekleme için `claude-opus-5-5` kullanılıyor. Daha küçük bir model maliyeti birkaç kat düşürebilir; güncel Anthropic fiyatlarıyla doğrulanmalı.
- **Kur ve Apple fiyat basamakları:** Yıllık plan TL sabit, maliyet dolar. Çeyreklik fiyat gözden geçirmesi gerekiyor.
- **İade:** %2–5 iade gelirden düşer, modele dahil değil.
- **Ücretsiz katman çok mu sıkı?** Ayda 2 foto, "Instagram gibi" vaadine göre az. Görev kareleri sınırsız olduğu için paylaşım akışı yine de dolu kalır. İlk ay verisiyle tekrar bakılmalı.

## 9. Bu çalışmada yapılanlar

- `src/premium/plan.ts`: `PREMIUM_FEATURES`, `LIMITS`, `TRIAL_CAPS`, `PLANS`, `canUse`, `remaining`, `allowance`.
- `src/premium/usePremium.ts`: `usePremium()` ve `useUsageStore` (persist anahtarı `dayframe-usage`, yerel tarihe göre günlük ve aylık sıfırlama).
- `app/paywall.tsx`: yeni görünüm.
  - Hareketli kare önizlemesi ve lime "HAREKETLİ" çipi.
  - `Appear` ile kademeli giriş yapan özellik listesi.
  - Seçilebilir plan kartları.
  - Yıllık plan seçiliyse `purchaseTrial`, diğer planlarda `purchasePremium`.
  - Geri yükleme ve `dismissPaywall` davranışı korunuyor.
- **Yapılmadı:** sunucu kotası, `animate-frame` edge function'ı, RevenueCat gerçek entegrasyonu, deneme süresinin 3 güne çekilmesi.
