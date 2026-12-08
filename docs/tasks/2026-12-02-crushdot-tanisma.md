# Haritadan tanışma ve güvenlik

Harita kartındaki **Tanışma isteği gönder** düğmesi o gün kullanıcıya gösterilen kişiye istek gönderir. Alıcı Mesajlar içindeki **Tanışma istekleri** kartında kabul veya ret seçebilir. Gönderen bekleyen isteği geri çekebilir. Haritadaki günlük seçimin süresi dolduğunda bekleyen istek Mesajlar’da kalır. Kabul edilen bağlantı Arkadaşlar’da görünür.

Kişi kartındaki güvenlik seçenekleri, engelleme onayı veya gerekçeli şikâyet açar. Şikâyet aynı işlemde kişiyi engeller. Engelleme iki hesabın birbirine görünmesini ve istek göndermesini durdurur. Şikâyet sunucuda moderasyon sırasına alınır. Bu sürüm operatör için ayrı bir moderasyon ekranı sunmaz.

## Canlı doğrulama

Dayko Free üretim projesine 20261208_nearby_safety.sql uygulandı. İki ayrı, doğrulanmış Supabase Auth test hesabıyla gerçek uygulama arayüzü iki bağımsız tarayıcı oturumunda çalıştırıldı. Hesaplar yalıtılmış bir test bölgesinde birbirlerinin piksel kartını açtı. İlk hesap karttan istek gönderdi, ikinci hesap Mesajlar’dan kabul etti. Kabul edilen bağlantı her iki kullanıcının sunucu oturumunda okundu.

İlk hesap “Diğer” gerekçesiyle şikâyet ve engelleme, ikinci hesap da açık karttan bağımsız engelleme işlemini tamamladı. İki oturumda karşı taraf haritadan ve ilişkilerden kayboldu. Üretimde yalnız test çiftine ait kayıtlar sorgulandığında bir moderasyon kaydı ve iki yönlü engel doğrulandı.

## Tasarım

Kartlar Bugün ekranındaki koyu zemin, açık renkli yüzey, yuvarlatılmış köşe ve hap biçimindeki düğmeleri kullanır. iPhone taban haritası koyu, düşük kontrastlı Apple Maps görünümünde çalışır. Bölge işaretleri ana sayfanın vurgu rengini kullanır.

İmzalı Release, fiziksel iPhone 14 Pro’daki ana uygulamanın üzerine kuruldu ve açıldı. Harita ve Mesajlar ekranları cihazdan alınan görüntülerle doğrulandı. Apple test çalıştırıcısı sistem kimlik doğrulamasında durdu. İki hesaplı tıklama testi, aynı canlı sunucuyu kullanan web arayüzünde geçti.
