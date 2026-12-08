# Crushdot ilk kurulum ve Pro teklifi

3 Aralık 2026 · Uygulama öncesi ürün planı

**1.0.2 (5) güncellemesi.** Üç tanıtım sayfası, hesap bazında kuruluma devam, ayrı profil ve paylaşım stili seçimleri ve ilk kareden sonra mağaza hazırsa Pro teklifi uygulandı. Doğum tarihi özeldir. Keşfet ve Harita yalnız tam doğum tarihine göre 18 yaşını dolduran hesaplara açılır. Eski bir doğum yılı kaydı tek başına erişim sağlamaz. İki inceleme hesabı ve onlara özel tanışma isteği canlıda hazırdır. Aşağıdaki ilk durum kaydı önceki sürümü anlatır. [İnceleme akışı](./APP-REVIEW.md) · [Gezinme planı](./tasks/2026-12-03-crushdot-yayin-plani.md)

## Bugünkü ilk açılış

Yeni cihaz, kayıtlı oturum yok ve Supabase etkin varsayımıyla kodda izlenen yol aşağıda. Bu inceleme fiziksel cihazda temiz kurulum testi içermiyor.

1. Açılış ve oturumun yüklenmesi. Ana yönlendirme tanıtımın iki tamamlanma işaretini kontrol ediyor.
2. Altı tanıtım sayfası sırasıyla “Günün, kare kare”, “Fotoğrafının Crushdot hâli”, “Bir görev, bir kare”, “Fotoğraf çekmeyi mi unuttunuz?”, “Aynı anın piksel hâlini paylaş” ve “Sevdiklerin, ana ekranında”. Geç ve son düğme hesap ekranını açıyor.
3. “Hoş geldin” kayıt görünümü. Var olan kullanıcı giriş görünümüne geçebiliyor. Gerçek hesap açıkken “Devam et” gösteriliyor. “Tekrar hoş geldin” için oturum hazır, gerçek hesap ile yerel profil sahibi aynı ve kurulum tamamlanmış olmalı.
4. Ad Soyad → doğum yılı ve onayı → ülke → Stil stüdyosu → karakter fotoğrafı veya örnek karakter → yakındakiler → bildirimler. Stüdyoda önce portre, sonra paylaşım stili seçiliyor. Kayıtlı yıl, ülke, karakter ve hesabın bölgesi ilgili adımların atlanmasını sağlayabiliyor.
5. “İlk karen hazır” ekranındaki “Başlayalım”, kurulumu tamamlayıp bekleyen daveti veya Bugün’ü açıyor. Bu düğmeye bağlı bir Pro teklifi yok.

Kodla karşılaştırmak için bkz. `app/index.tsx`, `src/onboarding/IntroPager.tsx`, `app/auth.tsx`, `src/onboarding/flow.ts`, `app/(onboarding)/complete.tsx` ve `app/paywall.tsx`.

## Önerilen ilk deneyim

| Sıra | Kullanıcının gördüğü | Dokunduğunda ne olur? |
| --- | --- | --- |
| 1 | Crushdot açılışı | Oturum ve doğru hesaba ait profil yüklenirken tek açılış görünümü kalır. |
| 2 | “Fotoğrafının Crushdot hâli” | Aynı fotoğrafın dönüşümü etkileşimli gösterilir. Geç her zaman hesap ekranına götürür. |
| 3 | “Bir görev, bir kare” | Ceren’le spor örneği aynı sayfada iki portreden ortak sahneye dönüşür. Örnek açıkça tanıtım görselidir. |
| 4 | “Sevdiklerin, ana ekranında” | İzin verdiğin kişinin widget’a kare gönderebilmesi anlatılır. “Başla” hesap ekranını açar. Burada izin istenmez. |
| 5 | Hoş geldin · Kayıt ol / Giriş yap | Yeni hesap doğrulanınca profil açılır. Tamamlanmış hesap doğrudan bekleyen hedefe veya Bugün’e döner. İptal ve bağlantı hatası aynı ekranda yeniden denenir. |
| 6 | Ad Soyad, ardından doğum bilgisi ve ülke | Sağlayıcıdan gelen ad düzenlenebilir. Tam doğum bilgisi gizli tutulur, profilde yalnız yaş görünür. Ülke seçimi konum izni açmaz. Yaşı belirsiz kişi sosyal keşfe katılmaz. |
| 7 | Stil stüdyosu | Profil portresi ve paylaşılan kareler için seçimler ayrı saklanır. Önceki seçimler hesap değiştirince diğer kişiye geçmez. |
| 8 | Karakterini oluştur | Kamera veya galeri kullanıcı dokununca açılır. Dilerse örnek karakterle devam eder. Üçüncü taraf yapay zekâya fotoğraf gidecekse ilk aktarımdan önce neyin kime gideceği açıklanır ve izin alınır. |
| 9 | İlk karen ve isteğe bağlı beta yorumu | Kullanıcı önce elde ettiği sonucu görür. Yerel örnek kullanılan modda sonuç örnek olarak sunulur. Paylaşılmasına izin verilmiş gerçek geri bildirim varsa karenin altında tek kısa alıntı ve “TestFlight katılımcısı” kaynağı yer alır. Alıntı yoksa bu alan hiç çizilmez. |
| 10 | Crushdot Pro | Yeni, ücretsiz hesabın ilk kurulumunda mağaza ürünleri hazırsa bir kez gösterilir. “Ücretsiz devam et” ile çıkılır. Başarılı alım veya geri yükleme de aynı hedefi açar. Aktif abonede ve ürün yüklenemezse teklif atlanır. |
| 11 | Bekleyen davet veya Bugün | Yakındakiler ilk açıldığında konum ve haritada görünürlük anlatılır. Bildirim izni ilk sohbet ya da hatırlatıcı eyleminde istenir. İzin reddi kişisel kullanımı engellemez. |

## Uygulamada önce çözülecek noktalar

1. **Yarım kurulum ve geri dönüş.** Bugün kök rota yarım profili yeniden Ad Soyad’a gönderiyor. Hesap değişiminde başka bir yol ad, yıl ve ülkeden kurulumun tamamlandığı sonucunu çıkarabiliyor. Hesap başına son tamamlanan adımı ve isteğe bağlı adımlardaki geçme kararını sakla. Doğrulama bağlantıları dahil tüm girişler aynı devam hedefini hesaplasın.
2. **Yaş sınırı.** Bugünkü form yıl alıyor ve geçilebiliyor. Yakınlık sorgularında yalnız yıl bilindiği için bu takvim yılında 18 olanlar da kapsam dışında kalabiliyor. Öneri, kişisel kullanım ile tanışma uygunluğunu ayrı tutmak ve sosyal kapıyı sunucuda kesin doğum gününe göre değerlendirmek. Mevcut kullanıcıyı tahmini bir günle yetişkin sayma.
3. **Çıkış hedefi.** İlk kareden teklife geçerken davet veya bildirim hedefini koru. Bugünkü paywall kapatılınca geri gidiyor, satın alma başarıyla sonuçlanınca kolaja geçiyor. İlk kurulumdan açıldığında iki çıkış da bekleyen hedefe dönmeli. Sonradan kolaj için açılan teklif kendi davranışını korur. Teklifin gösterilmesi, kapatılması ve gerçek abonelik ayrı durumlar olmalı.
4. **Teklif metni.** Gerçekte satın alınabilen ve çalışan faydayı örneğiyle göster. Yıllık plan için toplam yıllık bedel, aylık için aylık bedel StoreKit’ten gelir. Yalnız uygun hesapta deneme ve sonraki ücret görünür. Geri yükleme, kullanılabilir gizlilik ve kullanım koşulları bağlantıları ekranda yer alır. Mevcut fiyat altı metin koşulları anıyor, bağlantıları etkinleştirmek gerekiyor.
5. **İnceleme hazırlığı.** Yorum ekranı Apple şartı değil. Beta sözünü App Store puanı olarak sunma, uydurma değerlendirme ve yıldız ortalaması kullanma. Mağaza puanı istemek ayrı bir etkileşimdir. İnceleme notlarında çalışan hesap, örnek karşılıklı bağlantı, harita/sohbeti deneme yolu ve aboneliği geri yükleme adımları olmalı. İlk kullanıcı sayısına bağımlı bir inceleme akışı kurma. [Apple App Review Guidelines, özellikle 2.1, 3.1.2, 5.1 ve 5.6](https://developer.apple.com/app-store/review/guidelines/) · [Apple abonelik sunumu](https://developer.apple.com/app-store/subscriptions/)

## Girişi tamamlanmış sayacağımız cihaz testleri

- Temiz cihaz ve yeni hesapla hem Geç hem tam tur çalışır. Başla doğrulamasız kullanıcıyı Bugün’e götürmez.
- E-posta bağlantısı uygulama kapalıyken açılır. Profil yarıda kapanınca aynı hesap ilk eksik adıma döner. İkinci hesap öncekinin adımlarını devralmaz.
- Tamamlanmış ve aktif Pro hesap yeni telefonda profil kurulumuna veya teklife takılmaz.
- Fotoğraf vermeden, konum ve bildirim izinlerini reddederek ücretsiz kullanıcı Bugün’e ulaşır. Sosyal yaş koşulu sağlanmadan harita erişimi sunucuda kapalı kalır.
- Tekliften ücretsiz devam, iptal, satın alma, bekleyen ödeme, geri yükleme ve mağazaya erişilememe ayrı ayrı denenir. Aynı oturumda ikinci otomatik teklif çıkmaz. Satın alma iptali Pro açmaz.
- Davetle başlayan yeni hesap, ücretsiz devam veya başarılı satın alma sonrasında aynı davete döner. Normal açılış Bugün’e gider.
- 14 Pro’da büyük yazı, VoiceOver ve Hareketi Azalt ile başlıklar, ücret, kapatma ve devam düğmeleri okunup kullanılabilir.

Uygulama sırası önce hesap yönlendirmesi ve devam kaydı, ardından ilk kare ve teklif bağlantısı, son olarak cihaz ve StoreKit sandbox testleridir. Görev öneri algoritması bu teslimattan sonra ele alınır.
