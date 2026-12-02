# Birlikte planı · 2 Aralık 2026

Amaç: DayFrame’i tek kişilik bir yapılacaklar listesinden “birlikte yaşanan günler” uygulamasına genişletmek. Arkadaşını ya da sevgilini görevine etiketle, ikiniz de tamamlayınca ikinizin karakteri aynı karede buluşsun. Partnerinin gönderdiği kare de senin ana ekranındaki widget’a düşsün.

## 1. Onboarding v2 (görsel odaklı, 6 ekran)

Mevcut 3 ekranlık sayfalayıcı (`src/onboarding/IntroPager.tsx`) korunur, sayfa listesi genişler. Her ekranda büyük görsel, iki satır başlık ve tek satır açıklama yer alır. Hareket kuralları aynı kalır: yalnızca transform ve opacity, ζ≈0.86.

| # | Ekran | Görsel / hareket | Metin |
| --- | --- | --- | --- |
| 0 | **Karşılama** | Logo ortada ölçeklenir. Etrafında 6 küçük piksel kare yörüngede süzülür (yavaş, ±4 px). Lime parıltı. | “DayFrame” / “Günün, kare kare.” |
| 1 | **Fotoğraftan piksele** | Önce/sonra sürgüsü kendiliğinden kayar: gerçek fotoğraf → piksel hâli. 4 örnek sırayla değişir: köpek gezdirme, aynada selfie, kombin, spor salonu. Kullanıcı sürgüyü kendisi de çekebilir. | “Anını çek, piksele dönsün.” |
| 2 | **Bir görev, bir kare** | Mevcut deste sahnesi. | (aynı) |
| 3 | **Birlikte yap** | Yazı alanında “Ceren ile spor yap” yazılır. “@Ceren” lime etikete dönüşür. Görev iki telefon kartına aynı anda düşer. İki tik dolar ve iki karakterin spor yaptığı ortak kare açılır. | “Birini etiketle, birlikte yapın.” / “İkiniz de tamamlayınca ortak kareniz hazır.” |
| 4 | **Senin seçimin** | Aynı an iki kartta gösterilir: solda yapay zekâ karesi, sağda kendi fotoğrafın (bkz. §4 karar 1). Ortada “ya da” işareti var. | “Yapay zekâ çizsin ya da kendin paylaş.” |
| 5 | **Widget’ına düşsün** | iPhone ana ekranı maketi. Bildirim balonu “Ceren bir kare gönderdi” iner. Widget’taki kare yumuşakça yenisine geçer. | “Sevdiğin, ana ekranında.” / “Gönderdiği kare widget’ına piksel olarak düşer.” |

Sonrasında mevcut akış gelir: giriş, ad, karakter, bildirim izni.

### Gereken görseller (fal, onay gerekir)

Ekran 1 ve 3–5 için **kurgusal** kişilerle üretilir; gerçek kullanıcı yüzü kullanılmaz.
- Ekran 1: 4 çift (fotoğraf + piksel) = 8 görsel.
- Ekran 3: ortak spor karesi = 1 görsel.
- Ekran 4: yapay zekâ karesi + “kendi fotoğrafı” = 2 görsel.
- Ekran 5: widget karesi = 1 görsel.

Toplam yaklaşık 12 görsel, tahmini 0,5–1 $. Görseller `assets/images/onboarding/` altında paketlenir ve çevrimdışı çalışır.

## 2. Uygulama içi

- **Etiketleme:** görev ekleme alanında “@” ya da “ile” yazınca arkadaş seçici açılır. AI ayrıştırıcı (`parse-todo`) “Ceren ile spor yap” cümlesinden `participants: [Ceren]` çıkarır.
- **Bugün ekranı:** “Birlikte” şeridi. Her ortak görevde iki avatar ve iki tik görünür; karşı tarafın durumu canlı gelir.
- **Ortak kare:** iki taraf da tamamlayınca kare üretilir ve iki kişinin galerisine de eklenir. Kart üzerinde “Widget’ına gönder” düğmesi bulunur.
- **Kare gönder:** profil ya da sohbetten “Ceren’e kare gönder” seçilir. Kaynak: AI karesi ya da (karar 1’e göre) kendi fotoğrafın.
- **Partner modu (isteğe bağlı):** bir arkadaşı “partner” olarak işaretlersin. Onun gönderdikleri widget’a otomatik düşer; diğer arkadaşlardan gelenler önce gelen kutusunda bekler.

## 3. Altyapı

### Veri modeli (Supabase, RLS: yalnızca karşılıklı arkadaşlar görür)
- `friendships(user_a, user_b, status, is_partner, created_at)`: pilotta AsyncStorage’daki istek akışının sunucu karşılığı.
- `shared_tasks(id, owner_id, title, due_at, created_at)`
- `task_participants(task_id, user_id, status: invited|accepted|done, completed_at)`
- `joint_frames(id, task_id, image_path, source: ai|photo, created_at)`
- `frame_drops(id, from_id, to_id, image_path, source, created_at, seen_at)`: widget’a gidenler.
- Görseller özel bir depolama kovasında tutulur ve kısa ömürlü imzalı URL ile okunur.

### Akışlar
1. Görev etiketlenince `shared_tasks` ve `task_participants` satırları oluşur. Karşı tarafa push gider: “Arif seni ‘Spor yap’ görevine ekledi.”
2. Son katılımcı da tamamlayınca DB tetikleyicisi `generate-joint-frame` kenar fonksiyonunu çağırır. Fonksiyon iki avatarı alır, fal ile üretir ve `joint_frames` tablosuna yazar. İki tarafa da push gider.
3. **Widget’a teslim:**
   - Gönderim `frame_drops` tablosuna yazılır.
   - Alıcıya **sessiz push** (content-available) gider. Uygulama arka planda uyanır, PNG’yi indirir, mevcut paylaşılan anahtarlığa (`latestFrame`, App Group) yazar ve `WidgetCenter.reloadAllTimelines()` çağırır.
   - Yedek yol: widget 30 dakikalık zaman çizelgesinde kendisi de en son kareyi çeker. Bunun için anahtarlıkta kısa ömürlü bir okuma jetonu tutulur.
   - iOS 26 ve sonrasında WidgetKit’in push ile güncelleme desteği varsa ona geçilir (uygulama öncesi doğrulanacak).
4. Widget, “kendi karem” ve “partnerimden” olmak üzere iki tür gösterir. Widget ayarından hangisinin görüneceği seçilir.

### Pilot (sunucusuz) sürüm: önce bu
Keşfet pilotu gibi tek telefonda çalışır:
- Örnek arkadaş “Ceren” eklenir. Etiketlenen görev 10 sn sonra Ceren tarafından “tamamlanır”.
- Paketli ortak kare açılır.
- “Ceren kare gönderdi” yerel bildirimi gelir ve kare widget’a yazılır.

Böylece akışın tamamı cihazda denenir. Gerçek teslimat, sunucu kararı (§4 karar 2) netleşince bağlanır.

## 4. Senin kararın gereken noktalar

1. **Kendi fotoğrafını paylaşma.** Mevcut ürün kuralı (`src/pixel/convert.ts`): “kullanıcının kendi fotoğrafı asla başkasına gösterilmez”, yalnızca piksel paylaşılır. Senin yeni isteğin bunu esnetiyor. Seçenekler:
   - (a) Kendi fotoğrafı **yapay zekâsız** pikselleştirilir: cihazda basit piksel filtresi uygulanır, yüz ve kompozisyon aynen kalır. Kural bozulmaz.
   - (b) Gerçek fotoğraf **yalnızca partnere ya da karşılıklı arkadaşa** gider; Keşfet’e ve haritaya asla düşmez.
   - (c) Kural aynen kalır, her şey AI pikseli.
2. **Sunucu:** gerçek teslimat (iki telefon arası) Supabase ve push gerektirir. Ücretsiz katman pilot için yetebilir; ücretli proje (~10 $/ay) yalnızca onayınla.
3. **Görsel üretimi:** yaklaşık 12 fal görseli, toplam ~0,5–1 $.

### Verilen kararlar (2 Aralık 2026)
- **Karar 1 → (b):**
  - Kullanıcı yapay zekâ istemezse kendi gerçek fotoğrafını **yalnızca partnerine** gönderebilir. Keşfet, harita ve diğer arkadaşlar yine yalnızca piksel görür.
  - `convert.ts` kuralı buna göre daraltılır: `PixelArt` herkese açık paylaşım için zorunlu kalır. Ayrı bir `PartnerPhoto` türü ise sadece `frame_drops` yoluyla partnere gidebilir.
- **Karar 2 → önce pilot:** sunucusuz tek telefon akışı kurulacak, sunucu sonra.
- **Karar 3 → görseller üretilecek** (~12 adet, fal).

## 5. Uygulama sırası

1. Onboarding görsellerini üret (onaydan sonra) ve paketle.
2. Onboarding v2’yi kur: 6 ekran, karşılama ve önce/sonra sürgüsü. Simülatörde kare kare doğrula.
3. Pilot “Birlikte” akışı: etiketleme, Birlikte şeridi, ortak kare, widget’a gönder (yerel).
4. Widget: iki kaynaklı gösterim ve sessiz push ile yenileme.
5. Sunucu: tablolar, RLS, `generate-joint-frame`, push. Karar 2’ye bağlı.
