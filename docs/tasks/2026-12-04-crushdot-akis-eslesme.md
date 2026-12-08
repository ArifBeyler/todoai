# Crushdot · Akıştan tanışmaya

## Kullanıcının yolu

Keşfet sekme sırası soldan sağa **Crush · Etkinlikler · Akış**. **Etkinlikler** mevcut harita ve katılım deneyimini açar. **Akış** karelerin arasına kısa ilişki ve etkinlik soruları yerleştirir. **Crush** tanışmaya açık kişileri, önerilme gerekçesiyle birlikte listeler. Mevcut hikâyelerdeki “Haritada gör” ve etkinlik bölgesi bağlantıları harita detayını açmaya devam eder.

Örneğin iki kişi ilk buluşma için yürüyüşü ve hafta sonu gündüzü seçer. Birbirlerinin yaş ve tanışma tercihlerini de karşılarlarsa Deniz’in kartında “İkiniz de hafta sonu yürüyüşünü seçtiniz” görünür. Kullanıcı **Tanışmak isterim** veya **Geç** der. Deniz de kabul ederse mevcut Mesajlar akışında tek sohbet açılır. Sohbette **Bir yürüyüş planla** seçeneği Etkinlikler’e geçer. Gün ve yer ancak iki kişi karar verdiğinde kesinleşir.

## 1 · Akış ve soru arşivi

Yerel kaynak src/explore/questionArchive.json içinde 20 başlıkta 400 Türkçe soru, sabit kimlik ve konu bulunur. Akış günlük üç soruyu farklı konulardan seçer. Fotoğraf azsa Sorular filtresi üçüne de eriştirir. Yeni arşiv örnek kişilere cevap atfetmez. Mevcut kart kısa yazılı cevap kabul eder ve yeni cevapları cihazda hesaba göre saklar.

Sonraki sürümde iki cevap biçimi kullanalım. **Sohbet soruları** serbest metindir ve sıralama dışında kalır. **Tercih soruları** editörün hazırladığı sabit seçenekler kullanır. İlk pilot için 400 sorudan 40 tanesi seçilip seçenekleri tek tek yazılır. Şehir yürüyüşü, müzik, spor, sofra, zamanlama ve iletişim gibi konular dengelenir. “Fark etmez” nötr, “Geç” cevapsız sayılır. Kullanıcı cevabını düzenleyebilir ve silebilir. İlk oturumda üç soru yeterlidir, kalan arşiv zamanla açılır.

| Arşivden örnek | Kartta sunulacak seçenekler | Kullanımı |
| --- | --- | --- |
| İlk kahveyi yürürken mi içelim, oturarak mı? | Yürürken / Oturarak / İkisi de olur | İlk buluşma biçimi |
| İki kişilik oyunda işbirliği mi, tatlı rekabet mi? | Aynı takım / Rakip / İkisi de olur | Ortak etkinlik |
| Bir plan önerisi sesli mesajla mı, yazıyla mı gelsin? | Sesli / Yazılı / İkisi de olur | İletişim tercihi |
| İlk buluşmada sana hangi soru sorulsa gözlerin parlar? | Kısa yazılı cevap | Kullanıcı isterse sohbet başlangıcı |

Yayımlanan seçeneğin anlamı değişirse yeni sürüm açılır. Geçmiş cevaplar eski sürüme bağlı kalır. Eski cihaz kayıtlarının sahibi doğrulanamadığından sunucuya otomatik aktarılmaz. Hesap değişiminde ve çıkışta cevap listesi, taslak ve öneri önbelleği ayrılır.

## 2 · Crush

Pilot önerisi günde en fazla üç kişi. Kartta piksel portre, görünen ad, paylaşılmış ilgi ve doğrulanabilir bir ortak nokta yer alır. Bir kişinin özel yazılı cevabı veya konumu kartta gösterilmez. Yeni kullanıcı doğrudan sorulara geçebilir. Yeterli veri oluşuncaya kadar ilerleme, aday bulunamadığında boş liste, bağlantı hatasında yeniden deneme gösterilir. Listeyi yenilemek aynı gün aynı önerileri korur. Yerel önizlemedeki kurgusal kişiler “Örnek profiller” altında görünür.

Önerilere katılmak ayrı bir seçimdir. Kullanıcı hangi tercihlerin kullanılacağını görür, görünürlüğü kapatabilir ve cevaplarını silebilir. Yakındakiler’deki eski görünürlük bu seçimin yerine geçmez. Birinin etkinliğine katılmak da romantik ilgi sayılmaz. Tanışma kartından engelleme ve bildirme erişilebilir olmalıdır.

## 3 · Eşleştirme algoritması

İlk sürüm için açıklanabilir kurallar öneriyorum. Sunucu her iki yönde yetişkinlik, açık katılım, karşılıklı belirtilmiş tanışma ve yaş tercihleri, hesap durumu, engel, şikâyet ve mevcut bağlantıyı kontrol eder. Bölge kullanıcı tarafından tercih edilmişse yaklaşık bölge yeterlidir. Kişilerin kimliği veya ilgisi yazılarından tahmin edilmez.

Başlangıç denemesi için her iki kişinin en az üç konuda cevap vermesi ve ortak cevaplanmış en az beş tercih sorusu olması gerekir. Karşılaştırılabilir sorularda uyumlu seçenek sayısını toplam karşılaştırılabilir seçenek sayısına böl. Konu başına ortalama al, sonra konuları eşit ağırlıklandır. Böylece bolca müzik sorusu cevaplamak diğer konuların etkisini silmez. Nötr, atlanmış ve farklı sürümdeki cevapları pay ve paydadan çıkar. Beş geçerli cevap kalmazsa bekle.

Pilot eşiği olarak 0,65 ve en az bir somut ortak etkinlik deneyelim. Örneğin üç konuda uyum oranları 1/2, 2/2 ve 1/1 ise ortalama 0,83 olur. Kartın gerekçesini gerçekten uyuşan etkinlikten üret. Puanı kullanıcıya bir ilişki olasılığı gibi sunma. Eşit puanda daha az gösterilen uygun adaya öncelik ver. Geçilen çifti pilot boyunca tekrar önerme. Tercih veya engel değişikliğinde açık öneriyi ve bekleyen bildirimi yeniden değerlendir.

## 4 · Bildirimden mesaja

| Olay | Metin önerisi | Dokununca |
| --- | --- | --- |
| Yeni öneri hazır | Potansiyel crush’ların hazır | Crush listesi |
| İki taraf da tanışmak istedi | İkiniz de tanışmak istediniz. | Kabul edilmiş sohbet |
| Bildirim izni kapalı | Uygulamada yeni öneri işareti | Crush |

Kilit ekranında daha az ayrıntı isteyenler için “Crushdot’ta bir yenilik var” seçeneği sunulur. İzin, kullanıcı önerileri açtığında bağlam içinde istenir. Pilot önerisi günde en fazla bir öneri bildirimi, yerel saate göre 21.00–09.00 arasında sessizlik ve karşılıklı kabul başına tek bildirimdir. Öneri yoksa gönderim oluşmaz. Bildirim eskiyse bağlantı uygunluk kontrolünden sonra güncel listeye döner.

## 5 · Uygulama sırası ve kabul

| Sıra | Teslimat | Çıkış ölçütü |
| --- | --- | --- |
| 1 | Yerel Akış, arşiv, üç sekme | 400 benzersiz kimlik ve metin. Üç günlük kart farklı konu gösterir. Sekmeler, eski harita bağlantısı ve küçük ekranda uzun sekme adı denenir. |
| 2 | 40 seçenekli soru, hesap bazlı cevaplar ve öneriye katılım | Soru/şık sürümüyle kullanıcıya özel kayıt. Cevap düzenleme, silme, çıkış ve iki hesap arasında geçiş testleri geçer. |
| 3 | Sunucuda aday seçimi ve kart listesi | Uygun iki test hesabı karşılıklı önerilebilir. Üçüncü, engelli veya uygun olmayan hesap listelenmez. Gerekçeler kaynağındaki seçeneklere karşı doğrulanır. |
| 4 | Karşılıklı kabul ve bildirim | Çift dokunma, eşzamanlı kabul ve yeniden gönderimde çift başına tek bağlantı, tek sohbet, olay başına tek bildirim. iPhone 14 Pro’da uygulama kapalıyken bildirim doğru ekranı açar. |
| 5 | Kapalı TestFlight pilotu | Gerçek cihazda ilk soru → öneri → karşılıklı kabul → sohbet → etkinlik akışı yürür. Öneri yok, geç, şikâyet, hesap silme ve bildirim kapalı yolları da denenir. |

Supabase tarafında soru sürümü, seçenek, kullanıcı cevabı, öneri ayarı, öneri çifti, taraf kararı ve bildirim kuyruğu ayrı kayıtlar olur. Cevaplara yalnız sahibi ve gerekli sunucu işlemi erişir. İstemci yalnız kendi kartlarını okur. Mevcut kabul/engel kontrollerini mesajlaşma servisiyle paylaş. İkinci kabul, bağlantı oluşturma ve bildirim olayı tek işlemde kaydedilir. Gönderim öncesinde alıcı ve izin tekrar kontrol edilir. Hesap silme ve katılımdan çıkma açık önerileri kaldırır.

Pilot kararını soru tamamlama, yeterli cevap verdiği hâlde öneri alamayanların oranı, öneriden karşılıklı kabule ve ilk mesaja geçiş, geçme, engelleme ve bildirim kapatma üzerinden verelim. Ölçümlerde özel cevap metni tutulmaz. Düşük aday sayısında önce havuzun büyüklüğüne ve uygunluk nedenlerine bakılır. Eşik, günlük sayı ve bildirim sıklığı pilot sonucu ile ayarlanır.

Ortak kare, widget’ın kapalı uygulama testi, moderasyon, satın alma ve yayın hazırlığı ana bitirme planında takip edilir.

## İlk seçenekli sürümün durumu · 4 Aralık

40 soru Akış’a ve Sorular filtresine bağlandı. Her konudan iki soru var. Kullanıcı seçenek işaretleyebilir, değiştirebilir veya kaldırabilir. “Fark etmez” eşleşme hesabının dışında kalır. Crush sekmesindeki katılım seçimi, yetişkin hesabın adı, yaşı, piksel portresi ve ortak etkinlik tercihinin öneri kartında görünmesini açar. Bu sürüm ortak tercihlere göre en fazla üç kişiyi listeler. Tanışma isteği ve bildirim sonraki teslimattır.

20261224_crush_preferences.sql Crushdot üretim projesine SQL Editor üzerinden uygulandı. Canlı veritabanında iki geçici yetişkin test hesabı beş tercih seçip öneriye katıldı. Bir hesap diğerinin kartını gördü. Bir cevap kaldırılınca kart listeden çıktı. Test işlemi geri alındı. Yerel test ayrıca nötr cevap, engel, yaş, çıkış ve başka hesabın cevap tablosuna doğrudan erişememesi kontrollerini geçti. TypeScript ve Expo web paketleme geçti. TestFlight ve fiziksel cihaz kontrolü bekliyor.

5 Aralık güncellemesi. Yeni öneri bildirimi üretim sunucusunda çalışıyor. Yeni adaylar beş dakikada bir kontrol edilir. Bildirim cihazın yerel saatiyle 09.00–21.00 arasında, hesap başına 24 saatte en fazla bir kez gönderilir. Dokununca en soldaki Crush sekmesi açılır. İki hesaplı iPhone sonucu TEST-MATRISI.md içinde.

5 Aralık · Karşılıklı tercihler. `20261226_crush_match_preferences.sql` değişiklikleri canlı Crushdot projesinin ana veritabanına SQL Editor üzerinden tek işlemde uygulandı. Geçişten önce sıralama fonksiyonunun mevcut ve yeni tablonun eksik olduğu, işlem sonunda yeni tablonun oluştuğu doğrulandı. Mevcut üyeler kendi tanışma tercihlerini dolduruncaya kadar karşılıklı öneriye girmez. İki yeni QA hesabıyla tarih girilmeden yapılan öneri tercihi okuması her iki hesapta da `age_restricted` döndürdü.

### 10 soruluk mobil sürüm · 5 Aralık

Crush turu, kullanıcının Akış veya Crush ekranında verdiği seçenekli cevapları aynı hesap kaydından okur. “Fark etmez” turu ilerletir. Uyum hesabı iki kişinin belirli seçimlerine dayanır. Onuncu cevabın ardından liste sorgusu tamamlanınca hazır veya bekleme kartı açılır. Cihaz ve iki hesap testi için TEST-MATRISI.md içindeki “On soruluk Crush akışı” kaydına bak.

Mobil uygulama Türkçe ve İngilizceyi destekler. Bu turda canlıya uygulanmayan yayın değişiklikleri, iki hesap için on cevap şartını getiren `20261227_crush_questionnaire.sql`, bildirim dilini cihaz kaydına ekleyen `20261228_push_language.sql` ve `dispatch-notifications` ile `parse-todo` fonksiyonlarının güncel sürümleridir. Eski cihazların bildirim dili Türkçe kalır.
