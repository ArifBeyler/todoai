# DayFrame cihaz testi · 2 Aralık 2026

| Senaryo | Ortam | Sonuç |
| --- | --- | --- |
| Release sürümünü yükleme ve açma | Fiziksel iPhone 14 Pro, iOS 27.2.1 | Geçti. Uygulama açıldı ve işlem çalışmaya devam etti. |
| Karşılama, örnek görevi işaretleme, sahneyi değiştirme ve misafir adıyla ana sayfaya geçme | iOS 27 simülatörü | Geçti. |
| Örnek görevi geri alma, turda geri gitme ve turu atlama | Mobil boyutta Chrome | Geçti. 320 × 568 ekranda tur atlanabildi. |
| Alışkanlık kaydetme ve sistem bildirim iznini yanıtladıktan sonra ana sayfaya dönüş | iOS 27 simülatörü | Geçti. |
| Tek seferlik görev oluşturma ve yeniden açılışta kaydı doğrulama | Chrome | Geçti. Başlık ve tekrar tipi korundu. |
| Uygulamayı kapatıp yeniden açma | iOS simülatörü ve Chrome | Geçti. Misafir profilinden ana sayfaya döndü. |
| Bozuk tanıtım kaydıyla açılış | Chrome | Geçti. Uygulama tanıtıma döndü. |
| TypeScript denetimi ve iOS Release derlemesi | Mac | Geçti. |

## Bir sonraki ürün kararı

- Tanıtımdaki iki sahne uygulamayla gelen örnek görseller. Kişiselleştirilmiş üretim için Supabase ve görsel üretim servisinin gerçek bir iş üzerinden doğrulanması gerekiyor.
- İlk sürümde misafir adı ve görevler cihazda tutuluyor. Apple hesabıyla giriş ve cihazlar arası eşitleme ayrı iş.
- Abonelik ekranı test davranışı kullanıyor. Gerçek ödeme ve satın alma geri yükleme ayrıca doğrulanmalı.

## Beyaz tema ve piksel sahneleri

- Üç referans video yerel olarak incelendi. İlk videodaki yelpaze hareketi karşılamada, ikincideki görsel ve etiket sıralaması görev örneğinde, üçüncüdeki kart anlatımı widget tanıtımında kullanıldı.
- Mobil Chrome testinde dosya seçicisinden bir portre seçildi. Renk ve yüz örnekleri yerel olarak kaydedildi. Dört görev örneği, widget önizlemesi, gerçek bir görevin tamamlanması ve yeniden açılışta sahnenin görünmesi geçti.
- iOS widget küçük ve orta boyutları destekliyor. Son tamamlanan görevin resmi ve başlığı uygulama ile widget arasında ortak bir Keychain grubunda saklanıyor. Asıl portre widget’a aktarılmıyor.
- Sahneler pilotta cihazda çiziliyor. Yatak, yürüyüş, besleme, mama alışverişi ve okuma için ayrı çizimler var. Diğer görevlerde karakter, liste ve görev başlığı gösteriliyor.

## Kadıköy haritası

| Deneme | Ortam | Sonuç |
| --- | --- | --- |
| Bugün kartını büyütüp geri küçültme | iOS simülatörü ve mobil boyutta Chrome | Geçti. Kart Keşfet sekmesini seçti, geri oku Bugün’e döndü. Chrome’da harita geçiş boyunca aynı öğeydi ve ilk yüksekliğine geri döndü. |
| Alt bardan Keşfet’e giriş | iOS simülatörü ve mobil boyutta Chrome | Geçti. Bugün ve Takvim üzerinden harita açıldı. Deniz’in istek durumu iki girişten de okunabildi. |
| Deniz’in piksel işaretine dokunup Moda’daki yürüyüşünü açma | iOS simülatörü ve Chrome | Geçti. Haritadaki işaret doğru kişinin karesini açtı. |
| Örnek arkadaşlık isteği ve yeniden açılış | iOS simülatörü ve Chrome | Geçti. Deniz için gönderilen istek beklemede kaldı. Ece için istek düğmesi kullanılabiliyordu. |
| Keşfet etkinlik kartı | iOS simülatörü ve Chrome | Piksel işareti doğru görseli ve etkinliği açtı. Chrome’da yeni örnek istek gönderildi. Kişiler arasında geçiş, kartı kapatma ve tekrar açıldığında bekleyen isteğin görünmesi geçti. Release sürümü fiziksel iPhone 14 Pro’ya kurulup açıldı. |

## Günlük ve görev filtreleri

| Deneme | Ortam | Sonuç |
| --- | --- | --- |
| Küçük kareyi seçip büyük sahneyi değiştirme | iOS simülatörü ve Chrome | Geçti. Seçilen sahnenin başlığı ve görseli değişti. |
| Boş listeden görev oluşturma formunu açma | iOS simülatörü ve Chrome | Geçti. Simülatörde formdan geri dönüldü. Chrome’da bir görev kaydedildi. |
| Görev filtrelerini değiştirme | iOS simülatörü ve Chrome | Geçti. Chrome’da boş alışkanlık filtresinden tüm görevlere dönüldü, tek seferlik görev Hedefler altında tamamlandı ve piksel karesi açıldı. |

## Gece turu · 2 Aralık 2026 (cam alt bar, ayrı Keşfet ve Harita, profil, Pro)

| Deneme | Ortam | Sonuç |
| --- | --- | --- |
| TypeScript denetimi (`npx --no-install tsc --noEmit`) | Mac | Geçti, 0 hata. |
| Cam alt bar: Bugün, Keşfet, Harita, Mesajlar; seçili sekme lime | Mobil boyutta Chrome (375 × 812) | Geçti. Sekmeler arası geçiş yumuşak solma ile. |
| Haritayı doğrudan `/map` ile açma | Mobil boyutta Chrome | Geçti. Koyu harita döşemeleri bir iki saniyede yükleniyor, yüklenirken zemin koyu. CARTO anahtar istediği için OSM döşemesi CSS filtresiyle koyulaştırıldı. |
| Keşfet akışı: fotoğraf kartları arasında Günün sorusu kartı | Mobil boyutta Chrome | Geçti. Herkes, Yakınımda, Sorular filtreleri görünüyor. |
| Günün sorusuna cevap yazma ve yeniden açılışta görme | Mobil boyutta Chrome | Geçti. Cevap `dayframe-questions` altında kaydedildi, “Sen” satırı göründü. |
| Keşfet kartından “Haritada gör” | Mobil boyutta Chrome | Geçti. Harita sekmesi açıldı, Deniz’in etkinlik kartı seçili geldi. |
| Profil ekranı ve Profili düzenle | Mobil boyutta Chrome | Geçti. Kahraman görsel, ad, konum, ilgi alanları ve cam eylem düğmeleri göründü. Düzenleme ekranı kartları açıldı. |
| Paylaş ekranında “Hareketli kare” (ücretsiz kullanıcı) | Mobil boyutta Chrome | Geçti. PRO rozeti göründü, dokununca abonelik ekranı açıldı. |
| Abonelik ekranı ve test denemesi | Mobil boyutta Chrome | Geçti. Yıllık 2.499,99 TL seçili, 3 gün ücretsiz. Test satın alması Pro’yu açtı (gerçek ödeme yok). |
| Pro ile hareketli kare paylaşma | Mobil boyutta Chrome | Geçti. Günlük hak 2’den 1’e düştü (`dayframe-usage`), Keşfet kartında “Hareketli” rozeti ve döngülü yakınlaşma hareketi göründü. |
| Yazarak görev ekleme: “Cuma 10da toplantı, yarın akşam 7de annemi ara” | Mobil boyutta Chrome, yerel ayrıştırıcı | Geçti. Yazıyor göstergesi, iki kart: Cuma 10:00 “Toplantı”, yarın 19:00 “Annemi ara”. |
| iOS Release derlemesi ve simülatörde açılış (iOS 27, DayFrame Günlük) | Mac, Xcode | Geçti. Bugün, Keşfet, Harita (koyu Apple Haritalar) ve Profil ekranları açıldı. |
| iOS Debug derlemesi | Mac, Xcode | Kaldı. `RNWorklets` Hermes inspector sembolünde bağlama hatası. JS değişikliğiyle ilgili değil, Pods yeniden kurulunca tekrar denenmeli. |

Bilinen eksikler:

- Bu Mac’te CocoaPods kurulu olmadığı için `expo-blur` iOS derlemesine eklenemedi. Uygulama bunu algılayıp bulanıklık olmadan yarı saydam cama düşüyor. `pod install` sonrası bulanıklık kendiliğinden gelir.
- `npx expo prebuild --platform ios` mevcut `ios` klasöründe `ios.xcodeProjectBeta2` adımında hata veriyor (`removeFromProject`). Mevcut Xcode projesi kullanıldı.
- Hareketli kare şimdilik istemci tarafı döngülü hareket. Gerçek kısa video üretimi (`animate-frame` fonksiyonu, fal) ve sunucu tarafı kota henüz yok. Ayrıntı `docs/PREMIUM-PLANI.md` içinde.

## Sabah turu · 2 Aralık 2026

| Alan | Kontrol | Sonuç |
| --- | --- | --- |
| Navbar | Sıra Bugün · Harita · Mesajlar · Keşfet | Web 375×812 ✅ |
| Arkadaş şeridi | Gizle/göster tek zamanlayıcıyla (260 ms, aşmasız eğri); şerit, fotoğraf ve alttaki panel birlikte hareket ediyor | Web son durumlar ✅, cihazda his testi bekliyor |
| Ayarlar | Hesap, Gizlilik, Bildirimler, Kare üretimi, Uygulama, Çıkış onayı | Web ✅ |
| Ayar bağlantıları | Keşfette görün → kendi paylaşımlar harita/akıştan çıkar; Titreşim → `haptic()`; Görev hatırlatmaları → yeni görevde bildirim planlanmaz | Kod ✅ |
| Henüz kayıt amaçlı | Arkadaşlık isteği kimden, istek/mesaj bildirimleri | Sunucu tarafı gelince bağlanacak |
