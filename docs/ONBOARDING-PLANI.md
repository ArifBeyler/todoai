# Onboarding planı · 2 Aralık 2026

Referans: mavestudio “Onboarding screens for an ongoing design” (X, 3 video, her biri 4,5 sn). Videolar kare kare incelendi; aşağıdaki süreler o karelerden ölçüldü.

## 1. Referansta ne var

Ortak iskelet (üç ekranda aynı):
- Koyu zemin, üstte mavi-lacivert yumuşak ışık, sağ üstte “Skip”.
- Ortada bir “sahne” (kartlar), altında 2 satırlık başlık, gri alt metin, hap şeklinde sayfa noktaları, en altta tam genişlikte beyaz hap düğme.
- Her ekran girişte ~1,5 sn içinde sırayla kurulur, sonra durur. Düğme gri-soluk başlayıp beyaza dolar (~1,3–1,8 sn).

| Ekran | Sahne | Zaman çizelgesi (sn) |
| --- | --- | --- |
| 1 · “Things to do, picked for you” | Ortada fotoğraf kartı, iki yanda 3B eğik kartlar (coverflow yelpaze) | 0–0,16 orta kart 0,9→1 büyür · 0,16–0,40 yan kartlar arkadan açılır (rotateY ~±25°) · 0,6 konum etiketi · 0,6–0,9 başlık · 1,0 “Picked for you” etiketi · 1,2–1,6 düğme |
| 2 · “Save it, share it, book it” | Cam panel içinde fotoğraf destesi, altında mavi rozet ve avatarlar | 0–0,2 panel belirir · 0,3–0,8 deste yukarıdan düşüp karışır, son kart üste oturur · 0,8 “3 spots saved” · 0,9 rozet · 1,1–1,3 avatarlar + tarih · 1,3–1,8 düğme |
| 3 · “From idea to booked” | Dikey zaman çizgisi 1-2-3, kartlar sırayla sağ/sol | 0,3 çizgi aşağı çizilir + 1. kart soldan · 0,7 2. kart sağdan (hafif eğik) · 1,0 3. kart soldan · 1,0–1,4 başlık · 1,4–2,0 “Get started” |

## 2. DayFrame uyarlaması (3 ekran)

Mevcut `welcome / tasks / scene` slaytlarının yerini alır. Sonrası değişmez (giriş, ad, karakter…). Kendi rengimiz: koyu `#0D0F13`, lime vurgu `#C6F36B`, açık kâğıt kartlar.

1. **Kendi gününün karakteri ol.**
   - Sahne: yelpaze. Ortada senin piksel karen (yerelde “Yağmurlu akşam”, değilse varsayılan karakter), iki yanda yürüyüş ve kitap sahneleri.
   - Etiketler: “📍 Kadıköy” ve “✦ Senin için çizildi”.
   - Alt metin: “Fotoğrafından piksel karakterin çıkar; yaptığın her şey onun sahnesi olur.”
2. **Bir görev, bir kare.**
   - Sahne: cam panelde bir görev satırı (“Köpeği gezdir”) işaretlenir, tik atılınca kare destesi karışır ve yürüyüş sahnesi üste oturur.
   - Altta lime rozet “Bugün 3 kare”, avatarlar “Deniz ve Ece beğendi”.
   - Uygulamanın ana döngüsünü anlatır.
3. **Yaz, tamamla, paylaş.**
   - Sahne: 1-2-3 zaman çizgisi.
     - (1) Sohbet balonu: “Yarın 10’da koşu”, AI görevi kurar.
     - (2) Kare kartı: “Senin için çizildi”.
     - (3) Widget ve Keşfet: mini widget ve haritada piksel işaret.
   - Düğme: “Başla”.

Görseller: hepsi uygulamada zaten üretilen piksel sahneler (`renderScene`) ve yerel karen. Ücretli üretim gerekmiyor. İstersen 2–3 cilalı tanıtım karesini fal ile ayrıca ürettirebiliriz (tahmini ~0,08 $/görsel, onayınla).

## 3. Hareket hesapları (akıcılık)

Hedef: iPhone 14 Pro’da 120 Hz’de takılmasız, sallanmasız.

- **Yalnızca transform + opacity** animasyonu. Yerleşim (height, aspectRatio) animasyonu yok; arkadaş şeridindeki hata bu yüzden çıkmıştı. Hepsi Reanimated ile UI thread’de çalışır, JS meşgul olsa bile kare kaçmaz.
- **Kart yayı:** stiffness 180, damping 23, mass 1.
  - ω = √180 ≈ 13,4 rad/s, sönüm oranı ζ = 23 / (2·13,4) ≈ 0,86.
  - Aşım e^(−πζ/√(1−ζ²)) ≈ %0,5, yani gözle görülmez. Oturma süresi ≈ 4/(ζω) ≈ 0,35 sn.
  - Karşılaştırma: damping 18 olsaydı ζ ≈ 0,67 ve aşım %6 olurdu; “sallanma” hissi oradan gelir.
- **Metin ve düğme girişleri:** 420 ms, `bezier(0.2, 0, 0, 1)`; translateY 10→0, opacity 0→1, scale 0.98→1.
- **Sıra aralığı:** sahne öğeleri arasında 90–120 ms. Ekran başına toplam giriş ≤ 1,5 sn, düğme 1,2 sn’de dolar. Düğme baştan basılabilir, kullanıcı beklemez.
- **3B yelpaze:** `perspective: 900`, yan kartlar rotateY ±22°, translateX ±70, scale 0.88. En fazla 3 kart, gölgeler önceden çizilmiş (dinamik shadow yok).
- **Deste karışması:** 3 kart; her biri −6°/+4°/−2° açıyla 140 ms arayla düşer (translateY −40→0), son kart üste geçer.
- **Zaman çizgisi:** çizgi scaleY 0→1 (anchor üst, 600 ms). Kartlar ±24 px yandan, ±2° eğimle gelir.
- **Sayfa geçişi:** yatay kaydırma + “Devam”. Giden sahne 0,3× parallax ile kayıp solar, gelen ekranın girişi indeks değişince başlar. Geçişte hafif titreşim (ayarlardaki Titreşim’e bağlı).
- **Boşta:** orta kart 4 sn’lik ±3 px süzülme. Reduce Motion açıksa sadece 200 ms solma, son hâl doğrudan gösterilir.
- **Görseller:** önceden yüklenir (paketli görsel ve `renderScene` önbelleği), ilk karede boş kart görünmez.
- Metin bulanıklaşması (videodaki blur-in) RN’de pahalı olduğu için opacity + kayma + hafif ölçekle taklit edilir.

## 4. Uygulama adımları

1. `src/onboarding/IntroPager.tsx`: yatay sayfalayıcı, noktalar, Geç, Devam/Başla.
2. `src/onboarding/scenes/`: `FanScene`, `StackScene`, `TimelineScene` ve ortak `useEntrance(delay)` ile `springs.card`.
3. `app/(onboarding)/welcome.tsx` bu yeni akışı gösterir. `feature-one/two` kaldırılır, FTUE bayrakları aynı kalır.
4. Simülatörde kare kare doğrulama (videodaki gibi zaman çizgisi ekran görüntüleri), sonra iPhone’a kurulum.

Tahmini süre: 2–3 saat. Test: tsc, web 375×812, iOS simülatör, cihaz.
