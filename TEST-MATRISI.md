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

## Ortak görev karesi · 4 Aralık 2026

| Kontrol | Sonuç |
| --- | --- |
| İki katılımcı görevi bitirince oluşan kare | Yerel PostgreSQL testinde aynı görevin gönderen ve alıcı satırları alındı. Fiziksel iPhone 14 Pro üzerinde ayrı QA uygulamasında günlük ve widget senkronizasyonuna verildi. Her iki hesap aynı kare kimliğini ve aynı PNG özetini üretti. |
| Katılımcılar arasında hesap değişimi | Widget verisinde her katılımcı kendi hesap kimliğini ve diğer kişinin adını gördü. Görevle ilgisiz üçüncü hesapta ortak kare temizlendi. İkinci hesaba dönünce aynı kare geldi. |
| WidgetKit okuması | Fiziksel telefonda widget’ın Swift veri okuyucusu ayrı bir QA uygulamasından paylaşılan Keychain kaydını okuyup 336 × 240 görseli açtı. Yenileme modülü imzalı cihaz derlemesine dahil edildi. iOS ana ekranındaki çizim zamanı ayrıca ölçülmedi. |
| Günlükten göreve geçiş | Tarayıcıda gönderen ve alıcı kendi günlüklerindeki ortak kareye dokundu. Görevler’de ilgili satır genişledi. Fiziksel cihazda XCUITest otomasyon modu başlatılamadı. |
| Canlı etkinlik | Etkinlik şeması Crushdot üretim Supabase’ine kuruldu. Fiziksel iPhone 14 Pro’daki QA derlemesi uygulamanın etkinlik kodunu çalıştırdı. İlk hesap etkinliği açtı, ikinci hesap bölge listesinde bulup katıldı. Üretim sunucusu her iki hesap için bir katılımcı döndürdü. Düzenleyici iptal edince etkinlik iki listeden de kalktı. Bu testte ekran düğmelerine dokunma sınanmadı. |

## Crush öneri bildirimi · 5 Aralık 2026

- Üretim Supabase’inde iki geçici hesapla aynı önerinin yeniden taranması ikinci gönderimi oluşturmadı. Engellenen eş için bekleyen iş, gönderim öncesi kontrolde durdu.
- Fiziksel iPhone 14 Pro’da ayrı imzalı test uygulamasında iki hesap sırayla oturum açtı. Yalnız test cihazı kaydında gündüz saat dilimi kullanıldı. Apple sandbox her iki bildirimi kabul etti (HTTP 200).
- Her iki hesapta uygulama arka plandayken “Potansiyel crush’ların hazır” bildirimi geldi. XCUITest bildirime dokundu ve ortak tercihin gösterildiği öneri listesini doğruladı. İkinci hesapta sekmelerin soldan sağa Crush, Etkinlikler, Akış sırası da fiziksel ekranda doğrulandı.

## Karşılıklı Crush tercihleri · 5 Aralık 2026

- Yetişkin hesap için doğum tarihinden tercih ekranına geçiş, atlayarak sonraki adıma devam, yarım kalan adımı sürdürme ve 18 yaş altı akışı yerel yönlendirme kontrolünden geçti.
- Yerel PostgreSQL testlerinde yedi hesapla karşılıklı seçim, herkese açık tercih, eksik tercih, yaş sınırı, yalnız kendi cevabını okuma, düzenleme ve silme doğrulandı. İki hesaplı bildirim testinde tercih değişince kuyruktaki öneri teslimden önce elendi.
- Konu ortalamalarının eşit ağırlıklı uyum sınırında %65 kabul edildi ve yaklaşık %64,7 elendi. Liste ve bildirim aynı sıralama fonksiyonunu kullanıyor.
- Bu sürüm için TypeScript, Expo web ve iOS JavaScript paketleme kontrolleri geçti. Yerel bildirim testinde Apple servisine teslimat yerine kuyruktaki işin gönderime uygunluğu kontrol edildi.

### Canlı karşılıklı öneri ve bildirim · 5 Aralık 2026

`20261226_crush_match_preferences.sql` canlıya alındıktan sonra aynı fiziksel iPhone 14 Pro’da iki yeni yetişkin test hesabı sırayla onboarding’i tamamladı. Lale erkeklerle, Arda kadınlarla tanışmayı seçti. İkisi de Crush önerilerine katıldı. Lale’nin Akış’ta verdiği 8 cevap ve Arda’nın verdiği 7 cevap kendi hesaplarında doğrulandı. Her hesabın öneri listesinde diğer hesap yer aldı.

Uygulama arka plandayken canlı zamanlayıcı Arda için 13.10’da, hesap değişiminden sonra Lale için 13.15’te bildirim gönderdi (İstanbul). “Potansiyel crush’ların hazır” bildirimine fiziksel cihazda dokununca Arda’nın ekranında Lale, Lale’nin ekranında Arda listelendi. Hesap değiştirildiğinde cihazın bildirim kaydı etkin hesaba geçti. Her iki dokunma testi de başarılı oldu. Bu koşu ayrı imzalı iOS test uygulaması ve Apple sandbox bildirim ortamını kullandı.

## On soruluk Crush akışı · 5 Aralık 2026

Fiziksel iPhone 14 Pro’da normal Crushdot uygulamasından ayrı imzalanan QA uygulaması kullanıldı. Lale ve Arda, önceki turdaki iki yetişkin test hesabıdır.

| Kontrol | Cihaz sonucu |
| --- | --- |
| Akış cevaplarının kullanımı | Akış’ta hesabına kaydedilmiş sekiz cevabı olan Lale, Crush’a katıldığında doğrudan “Soru 9/10” gördü. Bir seçim yapınca “Soru 10/10” açıldı. |
| Soğuk açılışta kaldığı yer | QA uygulaması sonlandırılıp yeniden açıldığında Lale “Soru 10/10”dan devam etti. Son cevabın ardından sunucuda on ayrı cevap doğrulandı. |
| Aday bulunmayan sonuç | Diğer test hesabı önerilere kapalıyken Lale’de “Cevapların tamam.” ve uygun aday bulunmadığı bilgisi göründü. |
| Aday bulunan sonuç ve liste | Önceden yedi cevabı olan Arda, İngilizce arayüzde 8., 9. ve 10. soruları yanıtladı. Hazır sonuçtan listeyi açtığında Lale’nin adı ve ortak tercih göründü. Canlı API her hesapta on cevap ve karşı hesabı doğruladı. |
| Dil değiştirme ve yeniden açılış | Son test derlemesinde uygulama ayarından Türkçe ve İngilizce seçildi. Gerçek cihazda iki dilde de hem uygun aday hem bekleme ekranı görüldü. İngilizce gezinmede Explore, Events ve Feed etiketleri doğrulandı. |
| Profil ve düzenleme | Fiziksel cihazda Türkçe ve İngilizce Profil, dil seçimi ve İngilizce Edit profile ekranındaki alanlar açıldı. Son cihaz derlemesinde piksel kapak görselinin profil başlığından düzenleme düğmesine kadar kesintisiz uzandığı kontrol edildi. |
| Test verisinin kapanışı | İki QA hesabı tekrar önerilerden çıkarıldı. Sadece bu turda eklenen cevaplar kaldırıldı. Başlangıçtaki sekiz ve yedi cevap korundu ve canlı API üzerinden doğrulandı. |

## 5 Aralık 2026 · Etkinlik daveti ve Crush isteği

| Akış | Ortam ve sonuç |
| --- | --- |
| Etkinlik daveti | Mobil boyutta Chrome, iki ayrı test hesabı ve bağlı Supabase. Düzenleyenin paylaş düğmesinin ürettiği bağlantı ikinci oturumda doğru bileti açtı. İkinci kullanıcı katıldı. API üzerinden aynı katılım tekrarlanınca iki hesapta da tek plan kaldı. Test etkinliği iptal edildi. İşletim sisteminin paylaşım menüsü yerine paylaşım verisi yakalandı. |
| Crush listesinden sohbete | Mobil boyutta iki ayrı Chrome oturumu, yeni migration uygulanmış yerel test veritabanı. Öneri kartından istek gönderildi. Alıcı Mesajlar’da kabul edince gönderenin sohbeti açıldı. Alıcının yazdığı ilk mesaj gönderenin gelen kutusunda ve konuşmasında görüldü. |
| İstek ve sohbet erişimi | Yerel SQL regresyonu başka hesabın kart anahtarının kullanılamadığını, tekrar gönderimin tek istek bıraktığını ve bekleyen isteğin sohbet listesinde görünmediğini doğruladı. |
