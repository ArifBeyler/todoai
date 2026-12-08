# Crushdot · Yakındaki kişiler

Codex planlaması ve Claude Fable 5.2 danışmanlığı, 2 Aralık 2026. Ürün konseyindeki Jobs, Norman ve Rams perspektifleri simülasyondur. Gerçek kişilerin sözlerini veya onayını temsil etmez.

| Karar | Gerekçe |
| --- | --- |
| İlk sürümde ücretsiz hesapta günde 0–5 farklı kişi | Beş bir üst sınır. Yakında iki uygun kişi varsa iki kart gösterilir. Kimse yoksa kullanıcı kendi gününe dönebilir. |
| Yenileme aynı günün seçimlerini korur | Saatte beş yeni kişi, bir günde 120 kişiyi görünür yapabilir. Haritayı açan kişinin hareketinden veya yenileme sayısından yeni kota doğmamalı. Görünürlük kapatılınca kişi sonraki sorguda çıkmalı. |
| Haritada yaklaşık bölge ve piksel karakter | Birinin kapısına götüren iğne, tam mesafe, son görülme ve gerçek yüz fotoğrafı yayımlanmaz. Sistemin konum izni ile diğer kullanıcılara görünme ayrı kararlardır. |
| Kart açılışı tek, kısa bir geçiş | Bugün ekranındaki kart, boşluk ve yazı hiyerarşisi kullanılır. Tekrar yenilemede aynı kartlar zıplamaz. Hareketi Azalt tercihi gözetilir. |
| Premium için önce karakter, kare ve widget kişiselleştirmesi | Yüz, kesin konum ve görünmez olan profiller ödeme karşılığında açılmaz. Daha fazla kişi kotası için önce gerçek kullanım verisi gerekir. |

Fable seyrek bölgelerde üç kartla başlamayı ve erişimi davetli bir pilotla ölçmeyi önerdi. Codex beş tavanını tercih etti. Üç kişiyi zorunlu kılmak iki katılımcısı olan bölgeyi yapay olarak boş gösterir. İlk denemede bölge bazında boş geçen gün oranı ve karttan karşılıklı etkileşime geçiş ölçülebilir. Önerilen hedefler henüz ölçülmüş sonuçlar değildir.

Geniş tanışma lansmanından önce engelleme, bildirim ve moderasyon akışının çalıştığı ayrıca doğrulanmalı. Doğum yılı kullanıcı beyanıdır. Yalnız yıl biliniyorsa 18 yaşına girdiği yıl içindeki kişi için doğum günü kesinleşmeden yetişkin erişimi açılmaz.

## Uygulama ve doğrulama · 2 Aralık

Dayko Free üretim projesine ülke alanı ve Yakındakiler migration’ları uygulandı. Canlı şemada yetkiler ve oturumsuz erişim kontrol edildi. 16 sentetik hesapla ayrı PostgreSQL örneğinde günlük kota, eşzamanlı istek, yaş, bölge ve görünürlükten çıkış senaryoları geçti.

Fiziksel iPhone 14 Pro’da ana uygulama yerinde güncellendi. Aynı kodu kullanan temiz test kopyasında altı tanıtım ekranı, takma ad, doğum yılı, ülke, sistem konum iznini reddedip Ankara seçme, örnek karakter, bildirim reddi, ilk kare, yeniden açılış, profil ve harita test edildi. XCUITest bir testte sıfır hata bildirdi. Bağlı yetişkin hesapla kart açma ve kapatma web’de taklit sunucu yanıtlarıyla denendi. İki gerçek kişinin canlı keşfi ve haritadan tanışma isteği bu testin kapsamı dışındadır.
