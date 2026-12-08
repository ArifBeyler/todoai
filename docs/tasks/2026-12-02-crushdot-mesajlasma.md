# Crushdot · Kabul sonrası mesajlaşma

## Akış

1. Tanışma isteği kabul edilince kişinin harita kartında **Mesaj gönder** görünür. Günlük harita kartının süresi dolduğunda sohbet Mesajlar sekmesinden açılabilir.
2. Sunucu iki hesabın hâlâ uygun bir arkadaşlık ilişkisi olduğunu denetler. Mesaj geçmişi, gönderim ve sohbet listesi aynı erişim kurallarını kullanır. Engelleme veya arkadaşlığı bitirme iki tarafta da erişimi kapatır.
3. Sohbet ekranı Bugün’ün koyu başlığını ve yuvarlatılmış açık yüzeyini kullanır. Kullanıcı metin yazar, karşı tarafın yanıtını açık sohbette görür. Mesajlar sekmesinde son mesaj gösterilir.

## Veri ve teslimat

Canlı Dayko Free projesinde 20261209 ve 20261210 migration’ları uygulandı. Metinler 1–2.000 karakterdir. Sunucu yazma zamanını belirler. Yeniden denenmiş bir gönderimin aynı anahtarla yalnız bir kez kaydedilmesi veritabanında güvence altındadır. Geçmiş sayfa sayfa okunur. Bildirim ve okundu bilgisi bu teslimatın kapsamında değildir.

## Canlı cihaz testi · 3 Aralık 2026

İmzalı sürüm fiziksel iPhone 14 Pro’daki ana uygulamaya kuruldu. Aynı kodun izole test kopyasında Lale, Mavi’nin harita kartındaki **Mesaj gönder** düğmesini kullandı. Mavi, ayrı bir canlı Supabase Auth oturumunda gelen mesajı Mesajlar listesinden açıp yanıtladı. Yanıt iPhone’daki açık sohbete otomatik geldi. XCUITest bir testte sıfır hata bildirdi. Karşı hesapta sayfayı yeniden açınca geçmiş korundu, iki hesapta da her mesajın bir kez kaydedildiği doğrulandı.

Son olarak test hesaplarından biri diğerini engelledi. İki tarafta da okuma ve yazma erişimi kapandı ve sohbet listeden çıktı. Geçici hesaplar silindi.
