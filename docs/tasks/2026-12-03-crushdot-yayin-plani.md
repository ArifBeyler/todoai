# Crushdot ilk yayın planı

## Apple’ın deneyebileceği yol

İnceleme için önerilen deneyim üç dakika sürer. İnceleyici bir görevi bitirir, oluşan piksel kareyi görür, paylaşmayı kendi seçer. Haritada örnek bir yürüyüş kartını açar. Mesajlar’da hazır bekleyen bir tanışma isteğini kabul edip o kişiye yazabilir. İkinci hesapla yanıtı ve engelleme davranışını dener.

- İki kalıcı inceleme hesabı ve yalnızca birbirlerine görünür örnek içerik hazırla. Test verisini inceleme notlarında belirt. Tekrar girişte ve farklı ülkelerde bu akışı test et. İncelemeyi belirli bir mahallede olmaya, kişisel konum paylaşmaya veya kurucunun çevrimiçi olmasına bağlama.
- Mevcut e-posta girişi aynı cihazda açılan bağlantı gerektiriyor. İncelemeye gönderim öncesi sıradan kullanıcılara da açık, inceleyicinin bağımsız kullanabileceği bir giriş yöntemi sun veya Apple ile tam işlevli demo yolunu netleştir. Şifre ve erişim bilgilerini yalnız App Review Information alanına koy. Demo erişimi ile diğer kullanıcıların verilerini kesin olarak ayır.
- İnceleme notlarında keşif, karşılıklı kabul, sohbet, engelleme, şikâyet ve hesap silmenin yerini belirt. Fiziksel iki cihazlı bildirim kaydını ek kanıt olarak kullan. Premium yayınlanırsa satın alma ve geri yüklemeyi de incelemeye aç.
- Gönderim öncesi içerik filtreleme, şikâyeti karşılayacak kişi ve yanıt süresi, engelleme, erişilebilir destek iletişimi ve uygulama içi hesap silmeyi doğrula. Yaş derecelendirmesi ve gizlilik beyanları gerçek işleyişle örtüşmeli.

[Apple inceleme kuralları](https://developer.apple.com/app-store/review/guidelines/) · [İnceleme bilgileri](https://developer.apple.com/help/app-review/before-submitting-for-review/complete-review)

## Harita ve Keşfet için ilk deney

Kişisel görev ve kare varsayılan olarak özel kalır. Kullanıcı yalnız seçtiği kareyi keşfe açar. Örnek bir kart “Akşam yürüyüşümü bitirdim” der. İki kişi de yürüyüşü seçmişse “İkiniz de yürüyüşü seviyorsunuz” gerekçesi gösterilebilir. Özel görevlerden ilgi veya hassas özellik çıkarma.

Haritada yaklaşık bölgedeki uygun kişileri göster. Keşfet’te kişinin açıkça seçtiği ilgi ve tanışma amacıyla paylaşılan karelere ağırlık ver. Her iki yüzey aynı uygunluk ve engel kontrollerini, aynı kişi gösterim bütçesini kullansın. Tekrarları azalt ve daha az gösterilmiş uygun kişilere sıra ver. Sohbet karşı taraf isteği kabul edince açılsın.

İlk pilotu tek şehirde ve tek toplulukta aç. Günde en fazla beş farklı kişiyle başla. Uygun kişi yoksa kullanıcının kendi piksel günlüğüne devam etmesini veya arkadaş davet etmesini sağla. Yenilemeye basan kullanıcıya sahte profil veya kesin yeni kişi vaadi gösterme.

## Premium için sıra

- [ ] İlk kurulum testi sonrasında premium avantajlarını belirle. Seçilen avantajların örneklerini Pro ekranında yatay kaydırarak inceleme düzenini dene.

1. Ücretsiz sürümde temel kare oluşturma, karşılıklı istek, sohbet ve güvenlik kontrolleri kalsın.
2. İlk ücretli denemede piksel paletleri, sahne ve widget temaları, haftalık animasyonlu günlük dışa aktarımı sun. Böylece ilk kullanıcı bile satın aldığı değeri aynı gün görebilir.
3. Pilot yeterince yoğunlaşınca isteğe bağlı, gün içinde bir ek keşif paketi dene. Her 15 dakikada yeni kişi vaadi küçük havuzu tüketir. Ücretli öne çıkarma denenirse yalnız uygun ve görünür olmayı seçmiş kişilere, frekans sınırıyla sun.
4. Pilotta önce uygun kart gören kullanıcı oranını, kabul edilen istekten karşılıklı ilk mesaja geçişi ve engel/şikâyet oranını izle. Premium kararını bu sonuçlarla ve yaratıcı özelliklere gerçek satın alma ilgisiyle ver.

Bu sayfadaki eşleştirme ve ücretli özellikler ürün önerisidir. İlk denemede ayrı bir uygulama veya ayrı bir eşleştirme servisi gerekmiyor.

## Alt çubuk, Keşfet ve Görevler planı

Build 6 ile alt çubuk **Bugün · Görevler · Mesajlar · Keşfet · Profil** sırasını kullanır. Mesajlar ortada okunmamış sayısını taşır. Harita, Keşfet içindeki Akış seçeneğinin yanındadır. Harici beta incelemesine gönderilmiş Build 5’te Harita ayrı sekmedir.

| Ekran | İlk görünüm | Ana eylem |
| --- | --- | --- |
| Bugün | En son piksel kare, günün ilerlemesi ve birlikte yapılanlar | Kareyi aç veya “Görevlerimi gör” ile listeye geç. İlk günde “İlk görevimi ekle” mevcut oluşturma akışını açar. |
| Görevler | Açık görevler, tekrar edenler ve tamamlananlar | Görev ekle, detayını düzenle, tamamla veya geri al. Tamamlama sonucu aynı görev kimliğiyle günlüğe yansır. |
| Keşfet | Üstte **Akış / Harita** seçimi, ilk ziyarette Akış | Paylaşılan bir kareden “Haritada gör” seçilince Harita açılır ve o kart seçilir. |
| Mesajlar ve Profil | Mevcut gelen kutusu ve kişisel profil | Sohbet bildirimi doğrudan ilgili konuşmayı açar. |

### Ekran davranışı

- Ana sayfadaki kısa görev özeti ile Görevler ekranı aynı görev deposunu ve detay sayfasını kullanır. Yeni görev oluşturma ve güncelleme işlemleri tek kez kaydedilir. Boş liste ilk görev çağrısı, tümü bitmiş liste tamamlananları görüntüleme seçeneği sunar.
- İlk Görevler sürümü mevcut öncelik ve tekrar alanlarını kullanır. “Bugün” sayacı için hangi tekrarın hangi güne ait olduğunu ayrıca tanımlamak gerekir. Şu anki görev modelinde planlanan gün ve tekrar başına tamamlanma geçmişi yoktur. Öneri algoritması ve takvimli tekrarlar ikinci adımdır.
- Keşfet iki görünümün yaş, engel ve görünürlük denetimini paylaşır. Yalnızca kullanıcının keşfe açtığı kareler gösterilir. Kişisel görev başlığı ve konumu otomatik paylaşılmaz. Konum izni, kullanıcı Harita’daki “Yakındakiler” eylemini seçtiğinde istenir.
- Akıştan haritaya ve geri dönüşte son kart ve liste konumu korunur. Ana sayfadaki harita kısayolu ile eski harita bağlantıları Keşfet’in Harita sekmesine gider. Seçilen kartın görünürlüğü değiştiyse kart kapanır. Hesap değişince önceki seçimin ve harita kamerasının durumu temizlenir.
- Tanışma kapalıyken Keşfet’in neden kapalı olduğu açıklanır. Kişisel günlük ve görevler kullanılabilir. Alt çubuk, büyük yazı ve VoiceOver ile okunabilen sekme adları ve seçili durumunu sunar.

### Uygulama ve cihaz kontrolü

1. Keşfet’in iki görünümünü aynı ekran altında topla. Ana sayfa, eski harita bağlantısı ve “Haritada gör” girişlerinde odağı, geri dönüşü ve yaş kapısını doğrula.
2. Mevcut görev kartları ve oluşturma/detay akışından Görevler sayfasını kur. Ana sayfayı kısa özete indir. Eski görevler, çift dokunma, tamamlamayı geri alma ve uygulamayı kapatıp açma senaryolarını dene.
3. 14 Pro’da alt çubuğun güvenli alana, harita kartlarına ve Mesajlar rozetine etkisini kontrol et. Sosyal erişimi kapalı hesapla görev oluşturma ve günlük akışını ayrıca dene.
