# Crushdot pilotunu bitirme planı · 4 Aralık 2026

İlk teslimatın kullanıcı hikâyesi şu. Bir kişi uygulamayı kurar ve bir etkinlik açar. İkinci bir yetişkin haritada etkinliği görür, katılır, uygulamayı yeniden açınca katılımını görür ve ayrılabilir. Konum iznini reddeden veya sosyal özellikleri kullanamayan kişi kendi görevlerine ve günlüğüne ulaşabilir.

Beş ana sekme yeterli. Etkinlik oluşturmayı Keşfet içine, düzenleyen kişiyi etkinlik detayına, hesap ve gizlilik işlemlerini Profil içine yerleştirelim. Örnek etkinlikleri beta deneyimi olarak koruyalım. Sunucudan gelen etkinliklerin katılımı ve şikâyeti aynı sunucuda saklansın.

| Sıra | Ekran ve yapılacak iş | Backend ve bağımlılık | Bittiğini nasıl anlarız? |
| --- | --- | --- | --- |
| 1 · Bugün | Açılış, giriş/kayıt, rumuz ve doğum tarihi, isteğe bağlı aktiviteler, davete veya haritaya dönüş | Mevcut hesap ve yaş kurallarını kullan. Özel doğum tarihi ile herkese açık profil bilgisini ayrı tut. | Temiz kurulum, eski kurulumdan dönüş, ikinci hesap, davetle giriş ve konum reddi ayrı ayrı denenir. |
| 2 · Bugün | Keşfet → Etkinlikler, etkinlik oluşturma ve detay. Yaklaşık bölge, aktivite, zaman, düzenleyen, katıl/ayrıl, iptal, şikâyet ve boş liste | Etkinlik, katılım, rapor ve yetki kontrollerini arayüzle aynı dilimde yap. Önce yerel veritabanı, sonra pilot ortamı. | İki yetişkin hesap paylaşır ve katılır. Çift dokunma çoğaltmaz. İptal edilen etkinlik listeden kalkar. Engellenen kişi erişemez. |
| 3 · Bugün | Bugün ve Görevler. Yazılı/sesli kişisel görev, ortak davet, kabul/ret, iki kişinin tamamlaması, ortak karenin günlükte görünmesi | Mevcut görev RPC’lerini ve iki tarafın tamamladığı karenin son durumunu doğrula. Günlük ve widget aynı kare kimliğini kullanmalı. | Tek taraf tamamlayınca diğeri tamamlanmış görünmez. İkisi bitirince tek kare oluşur. Yeniden açılışta korunur. |
| 4 · Pilot | Profil, düzenleme, başka birinin sınırlı profili, gizlilik, engelleme, yardım ve hesap silme | Profil sahibi, yabancı ve engellenen hesap için ayrı erişim. Kullanıcı silinince etkinlikleri, katılımları ve kişisel içeriği kontrol et. | İkinci hesap yalnız paylaşılan alanları görür. Çıkış veya hesap değişimi önceki kişinin seçimini taşımaz. |
| 5 · Pilot | Mesajlar, istek kutusu, sohbet, okunmamış rozeti ve bildirimden dönüş | Mevcut karşılıklı kabul, engel ve push hattını kullan. Etkinliğe katılmak tek başına sohbet izni vermez. Şikâyetin incelenebildiğini doğrula. | İki hesapta kabul, yanıt, okundu ve engelleme denenir. Fiziksel cihazda bildirim doğru sohbete açılır. |
| 6 · Pilot | Keşfet fotoğraf akışı, gönderi oluşturma/silme, gönderiye özel tanışma tercihi | Yükleme, görünürlük, konum meta verisi temizliği, rapor ve silme birlikte teslim edilir. Gerçek fotoğrafın kimlerle paylaşılacağı mevcut ürün kararına göre açıkça gösterilir. | Bir gönderide açılan tercih diğerine taşınmaz. Silinen veya engellenen içerik ikinci hesapta kaybolur. |
| 7 · Yayın adayı | Pro, satın almayı geri yükleme, kolaj, widget, ayarlar ve hesap desteği | StoreKit ürünleri ve gerçek hak durumu, widget paylaşım izni, inceleme hesabı ve moderasyon sorumlusu doğrulanır. | iPhone 14 Pro’da satın alma/iptal/geri yükleme, widget ve hesap silme tamamlanır. Büyük yazı, VoiceOver ve Hareketi Azalt ile ana akış tekrar edilir. |

## Çalışma sırası

Codex kapsamı seçer ve test kanıtını toplar. Opus 5.5 uygulamayı yazar. Fable 5.2 veri erişimini, ekran davranışını ve regresyonları inceler. Önce iki hesaplı etkinlik yolunu pilot ortamda kapatırız. Ardından sosyal ve kişisel akışları aynı sürümde birleştiririz. Fiziksel cihaz ve iki hesapla doğrulama yayın adayından önce gelir.

## İlk kod teslimatının kapsamı

- Keşfet’te pilot kaynağı seçildiğinde sunucudan görünür etkinlikler alınır. Liste boşsa oluşturma eylemi sunulur. Örnek modundaki RSVP, mesaj ve raporlar canlı listeye taşınmaz.
- Oluşturma formunda başlık, aktivite, başlangıç zamanı ve yaklaşık bölge bulunur. Düzenleyen kimliği oturumdan gelir. Kişinin ev adresi veya cihazının kesin koordinatı gerekmiyor.
- Katılma ve ayrılma aynı üyeliği günceller. Ağ yanıtı gelmeden ekranda kesinleşmiş katılım gösterilmez. Etkinlik iptal edilirse açık kalan detay güncellenir.
- Şikâyet, etkinlik kimliği ve nedeni ile moderasyon kuyruğuna girer. Başarı mesajı ancak kayıt oluştuğunda gösterilir. Düzenleyenle mevcut sohbet varsa açılır. Yeni sohbet için karşılıklı kabul akışı korunur.
- Test sırası yerel veri sözleşmesi, istemci/sunucu entegrasyonu, iki pilot hesabı, fiziksel cihaz şeklindedir. Anahtar açılmadan önce oluşturma, iptal, katılım, engelleme, yaş sınırı ve rapor testleri geçmelidir.

## 4 Aralık kontrol kaydı

- TypeScript denetimi ve Expo’nun iOS ile web paketlemeleri geçti.
- Yerel PostgreSQL uyumluluk testinde 13 migration uygulandı. Supabase Auth için test tabloları kullanıldı. Zamanlanmış push migration’ı bu koşumun dışında kaldı.
- Güncel şemada AI bütçesi, özel doğum tarihi, inceleme hesapları ve ortak görev SQL testleri geçti. Eski arkadaşlık ve kimlik testleri kendi migration sürümlerinde geçti. Güncel şemada ikisi de örnek kullanıcının yaşı doğrulanmadığı için davet oluştururken durdu. Test verilerini güncellemek yayın öncesi iştir.
- Ortak görev başlığı hem formda hem SQL’de 80 karakter. Görevler ekranı hazır ortak karede tamamlama düğmesini devre dışı bırakıyor. Önceliği günlüğe yansıtma ve iki cihazda yeniden açma kontrolüne ver.
- Opus 5.5 kodlama ve Fable 5.2 danışmanlık oturumları başlatıldı. İkisi de beş saatlik kota sınırında kesildi. Bu oturumlar kod veya tamamlanmış inceleme teslim etmedi.
- Xcode Release derlemesi geçti ve uygulama iOS 27 simülatöründe açıldı. Tarayıcıda standart yapı Başla’dan hesap ekranına ulaştı. Sunucu ayarları bulunmayan yerel yapıda rumuz ve doğum tarihi girildi, aktiviteler atlandı, Moda’daki ilk etkinlik göründü ve sayfa yenilenince Keşfet korundu.
- Ayrı bir yapılandırma hatası doğrulandı. Supabase URL ve anahtar değişkenleri açıkça boş metne ayarlanırsa web başlangıcında istemci hata veriyor. Değişkenler tanımsızken yerel kullanım çalışıyor.

### Kota sıfırlandıktan sonra

Fable 5.2 mevcut etkinlik ekranını inceledi. Canlı kayıt ve örnek kayıtların ayrılması, hesap değişiminde isteklerin eski hesabı kullanmaması, karşılıklı kabul olmadan mesaj gönderilmemesi ve şikâyetin belirli etkinliğe bağlanması öncelikli. Pilot açılmadan önce bir moderatörün raporu görüp etkinliği kaldırdığı akış da denenmeli.

Opus 5.5, Supabase ayarları boşken açılışı durduran hatayı düzeltti. Aynı boş değerlerle yeniden paketleyip ilk kurulumdan haritaya kadar doğruladım. 16 yaşındaki yerel profilde Keşfet yaş sınırını gösterdi ve sayfa yenilenince korudu. Yetişkin yerel profilde Bugün, Görevler, görev oluşturma, Mesajlar, Profil, profil düzenleme, Ayarlar, Hesap ve Pro ekranları açıldı.

### Etkinlik pilotunun yerel teslimatı

Opus 5.5, etkinlik kartı ve haritasını Supabase fonksiyonlarına bağladı. Pilot yapılandırması `EXPO_PUBLIC_LIVE_EVENTS=1` kullanır. Varsayılan betada onaylı örnek harita açılır. Pilot için aynı ortamda `20261217_events.sql` uygulanmış olmalıdır.

- Düzenleyen aktivite, zaman ve yaklaşık buluşma yeri seçer, etkinliği oluşturabilir ve iptal edebilir. Diğer yetişkin hesaplar uygun etkinliği görebilir, katılabilir ve ayrılabilir. Yakın bölgedeki etkinlikleri görmek için Yakındakiler’de görünürlük seçilir. Kendi ve katılınan etkinlikler bölge paylaşımı kapalıyken de listelenir.
- Ekran şikâyet onayından önce engellemenin sonucunu açıklar. Sunucu şikâyeti kaydeder, düzenleyeni engeller ve mevcut sosyal bağlantıyı kapatır. Mesaj eylemi yalnızca uygun, daha önce kabul edilmiş bağlantı için açılır.
- Sekiz SQL test paketinin tamamı son şemada geçti. Yerel testte Supabase Auth yerine test hesapları, dış push çağrısı yerine etkisiz bir işlev kullanıldı. Fable 5.2 son etkinlik ekranını tekrar inceledi. TypeScript denetimi geçti.
- Sıradaki teslimat pilot Supabase ortamında gerçek kimlik doğrulamasıyla iki hesap ve iPhone 14 Pro kontrolüdür. Ardından ortak görev karesinin günlüğe ve widget’a yansıması ile gerçek push teslimatı gelir.

Son tarayıcı kontrolünde yerel test oturumunu kullanan uygulamanın gerçek etkinlik SQL fonksiyonlarına gönderdiği istekleri çalıştırdım. İlk hesabın etkinliğini ikinci hesap ekranda gördü, katıldı, ayrıldı ve şikâyet etti. Liste, engellemeden sonra boşaldı. Formdan yeni etkinlik yayınlayıp detay ekranından iptal etme de geçti. Pilot seçeneğiyle iOS Release derlemesi simülatörde açıldı. İki bağlı Supabase hesabı da pilot dal listesini okumak için yetki vermediği için uzak pilot ortamı doğrulanamadı.

## Güncel öncelik

Arif’in son yönlendirmesiyle ilk iş Keşfet Akışı, 400 soru ve Potansiyel Crush’ların sekmesidir. Uygulama sırası ve kabul koşulları [Akıştan tanışmaya](2026-12-04-crushdot-akis-eslesme.md) planındadır. Aşağıdaki maddeler sonraki işleri kapsar.

## Widget sonrasında önerilen sıra · 4 Aralık akşamı

1. **Widget kabulü.** İmzalı aday sürümde sunucu ve bildirim hattını kontrol et. İki test hesabıyla iPhone 14 Pro’da alıcı Crushdot’u açmadan gönderilen karenin ana ekranda belirdiğini gör. Hesap değişince eski hediye temizlenmeli.
2. **Keşfet → Planlarım → Günlük.** Aynı aday sürümde ilk hesap etkinlik açsın, ikincisi haritadan katılsın. Özel plan yalnız ikisinde görünsün. İlk onayda plan açık kalsın. İkinci onaydan sonra geçmişe geçsin ve iki günlükte aynı kare görünsün. Uygulamayı kapatıp açarak sonucu doğrula.
3. **Mesajlar ve güvenlik.** İsteği kabul et, yanıt gönder, gerçek bildirime dokunup doğru sohbeti aç. Engelleme teması kesmeli. Etkinlik şikâyeti moderatöre ulaşmalı ve kaldırılan içerik diğer hesaptan kaybolmalı.
4. **Diğer günlük kullanım akışları.** Temiz kurulum ve izin reddiyle kişisel göreve erişimi, yazılı ve sesli görev oluşturmayı, günlükte Sen kutusundaki + ile haritada hikâye paylaşmayı ve silmeyi cihazda dene.
5. **Yayın adayı.** StoreKit sandbox satın alma ve geri yükleme, hesap silme, inceleme hesapları ve temel erişilebilirlik kontrollerini aynı sürümde tamamla. Sonra Alara’ya Keşfet’ten ortak kareye kadar tek senaryolu TestFlight denemesi hazırla.

Bu sıra planlamadır. Cihaz sonucu ve kullanılan sürüm her adım yürütüldüğünde test matrisine eklenir.
