# Crushdot mesajlaşma · yayın hazırlığı

5 Aralık 2026. Ana sayfadaki paylaşım yanıtından başlayan bire bir sohbet için çalışma planı.

| Alan | Mevcut durum | Yayından önce kabul ölçütü |
| --- | --- | --- |
| Sohbet önerileri | Doğrudan mesaj ekranında boş sohbet için iki düzenlenebilir başlangıç cümlesi var. | Öneriye dokununca taslağa gelsin. Kullanıcı Gönder’e basınca alıcıda bir defa görünsün. Mevcut konuşmada öneriler gizlensin. |
| Paylaşıma yanıt | Ana sayfanın kart içi mesaj alanı görsel prototipte. | Alıcı kullanıcı ve paylaşım kimliği sunucuda doğrulansın. Alıcı, yanıtın üstünde ilgili paylaşımı görsün. Silinen veya erişime kapanan paylaşımın görseli yeniden gösterilmesin. |
| Fotoğraf | Yerel sohbet kamera ve galeri seçimini destekliyor. Gerçek hesapların mesaj servisi metin taşıyor. | Kullanıcı seçimden sonra fotoğrafı ve alıcıyı görüp iptal edebilsin. Özel dosya yüklemesi ve mesaj kaydı tutarlı olsun. Alıcı sohbeti yeniden açtığında da görseli açabilsin. |
| Erişim ve saklama | Önceki gerçek fotoğraf tercihi partnerle ve yerel cihazla sınırlı. | Gerçek fotoğrafın hangi sohbetlerde gönderilebildiğini netleştir. Dosya erişimini sunucuda gönderici ve yetkili alıcıyla sınırla. Engelleme, hesap silme ve yarım yükleme temizliğini doğrula. Fotoğraf konum verisini aktarma. |
| Hatalar ve bildirimler | Metin gönderimi yeniden denemede aynı işlem kimliğini kullanıyor. | Fotoğrafta da bağlantı kesilince yeniden deneme tek mesaj oluştursun. Yeni fotoğraf, gelen kutusu ve bildirimde anlaşılır görünsün. Bildirime dokununca doğru konuşma açılsın. |
| Şikâyet ve engelleme | Doğrudan mesaj yetki kontrolünde engel sorgusu var. | Alıcı ilgili mesajı bildirebilsin ve kişiyi engelleyebilsin. Engelden sonra yeni mesaj ve yeni medya erişimi reddedilsin. |

## İki hesapla kabul turu

1. A, B’nin paylaşımından sohbeti açar. Öneriyi seçip düzenler, gönderir. B göndereni ve ilgili paylaşımı doğrular.
2. A kameradan, B galeriden fotoğraf seçer. İkisi de önce iptali, sonra gönderimi dener. Diğer cihazda küçük resim ve tam ekran açılışı doğrulanır.
3. Yükleme sırasında bağlantı kesilir. Yeniden deneme ve uygulamayı açıp kapama sonrasında iki tarafta da tek mesaj görünür.
4. B uygulama arka plandayken bildirimi açar. Doğru sohbet ve okunmamış sayısı kontrol edilir.
5. Erişim kuralının izin vermediği bir gönderim, engellenmiş bir kullanıcı ve sohbet dışı bir hesapla doğrudan dosya erişimi denenir. Hesap silindikten sonra sunucudaki medya temizliği kontrol edilir.

Bu tur tamamlanınca cihazlar, sürüm ve gözlenen sonuçlar test matrisine işlenir.
