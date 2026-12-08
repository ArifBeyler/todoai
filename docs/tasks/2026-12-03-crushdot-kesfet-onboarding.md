# Crushdot Keşfet odaklı ilk kurulum

3 Aralık 2026 · Uygulama planı

Crushdot’ta ilk açılışın hedefi yakındaki etkinlikleri göstermek. Kullanıcı bir etkinliği inceleyebilir, fotoğraf paylaşabilir ve isterse yeni insanlarla tanışmaya açık olduğunu belirtebilir.

## Önerilen akış

1. Mevcut açılış tasarımında bir etkinlik kartı göster. «Yakınındaki etkinlikleri keşfet» başlığı ve «Başla» düğmesi yeterli.
2. Takma ad ve doğum tarihini tek ekranda al. Mevcut 18+ denetimini koru. Hesap doğrulamasını, mevcut izinler elverdiğinde ilk paylaşım, katılım veya tanışma isteğine ertele. Ülkeyi yalnız mevcut ürün kuralları gerektiriyorsa bu aşamada sor.
3. «Neler yapmayı seversin?» sorusunu atlanabilir tek ekranda sor. Yürüyüş, kahve, konser, sergi, spor ve masa oyunu gibi seçenekler sun. Kullanıcı üçe kadar seçenek işaretleyebilir. Seçimler haritada benzer uzaklıktaki etkinliklerin sırasını etkiler. Ek soru gerekirse «Ne zaman daha müsaitsin?» ile başla ve yanıtı etkinlik saatlerini sıralamak için kullan.
4. Son düğme Keşfet → Etkinlikler haritasını doğrudan açar. Kayıtlı yaklaşık konum varsa başlangıç kamerasında kullan. Konumsuz İstanbul pilotu Kadıköy’den başlar. Başka bölgede etkinlik yoksa boş durumu göster. Kullanıcı isterse daha sonra şehir seçebilir veya konum izni verebilir.
5. Etkinlik kartında «Katıl», fotoğraf kartında paylaşımın içeriği öne çıkar. «Tanışmaya açığım» fotoğraf gönderisi başına isteğe bağlıdır ve kapalı başlar. Tanışma isteği ve sohbet için mevcut karşılıklı kabul davranışını koru.

Açılışın mevcut ışık geçişlerini, hareketli kart girişlerini, düğme stilini ve Hareketi Azalt desteğini kullan. İlgi alanı seçiminde profildeki animasyonlu `InterestChip` bileşenini yeniden kullan. Öneri tercihleri başlangıçta özel kalır. Kullanıcı profilinde ayrıca görünür kılabilir.

## Uygulama sırası

1. **Açılışı sadeleştir.** Karakter ekranı, piksel turu, stil seçimi ve kurulum teklifini ilk açılış yönlendirmelerinden çıkar. Eski `character`, `style`, `stylePhoto` ve `offer` adımlarından devam eden hesapları eksik gerekli bilgiye, ardından Keşfet’e yönlendir. Davet bağlantılarının önceliğini koru.
2. **Stil üretimini geçici olarak kapat.** Profildeki stil stüdyosu girişlerini ve ilk kurulum portre çağrısını devre dışı bırak. Mevcut stil sonuçlarını sakla. Todo ayrıştırma ve görsel üretimi aynı genel AI ayarına bakıyorsa yalnız görsel üretime ait açma kapama denetimi ekle. Keşfet kamera ve galeri akışında fotoğrafı cihazda hazırla.
3. **Pilot paylaşımını hesaplar arasında çalıştır.** Etkinlik ve fotoğraf gönderisi için ayrı kayıt türleri kullan. Gönderi paylaşanın seçtiği fotoğrafı, kısa metni, isteğe bağlı yaklaşık konumu ve gönderiye özel tanışma tercihlerini alır. Fotoğraflarda konum meta verisini taşımadan; silme, şikâyet ve engellemeyi iki hesapla doğrula.

## Kabul kontrolleri

- iPhone 14 Pro’da temiz kurulum, eski karakter ekranından devam, 18 yaş altı hesap, davet bağlantısı ve konum reddi akışları.
- Açılıştan haritaya geçişte stil veya portre üretimi isteği oluşmaması.
- İlgi alanı sorusunu atlayan kişinin haritaya ulaşması. Seçim yapan kişide benzer uzaklıktaki uygun etkinliğin öncelik kazanması.
- Kadıköy’den Üsküdar’a kaydırınca eski işaretlerin kaybolması ve örnek etkinliklerin beş saniye arayla açılması.
- İki test hesabında düz fotoğraf paylaşımının etiketsiz görünmesi ve işaretlenen gönderide «Tanışmaya açık» etiketinin görünmesi. Tercihin diğer gönderilere taşınmaması.
