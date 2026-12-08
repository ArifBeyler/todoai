# Crushdot · İlk profil ve izinler

## Ürün kararı

Mevcut turu, fotoğraftan piksel karaktere geçişi ve ilk kare ödülünü koru. Eklenecek iki kısa profil adımı doğum yılı ve manuel ülke seçimi. Takma ad → doğum yılı → ülke → karakter → isteğe bağlı bildirim → ilk kare sırasını temel al. Amaç, ilk görevine giden yolu kısa tutarken hesap bağlandığında eksik bilgileri tamamlayabilmek. Uzun anket, flört tercihleri veya kişi listesi istemiyoruz.

- Doğum yılı için mevcut özel alan, doğrulama ve tek yazımlık sunucu sözleşmesini kullan. Göndermeden önce düzeltme fırsatı ve anlaşılır bilgi sun. Doğum yılından kesin yaş çıkarma. Yetki kararını mevcut sunucu kuralı verir. Eksik bilgiyle solo görevler kullanılabilir.
- Ülke seçimini arama ve yerelleştirilmiş ülke adlarıyla yap. ISO iki harfli değeri sakla. GPS ya da şehir isteme. Ülke varsayımı yapma. Özel profilde doğru hesaba ait değeri kaydet, hesap değişimi ve yeniden girişte koru. Profil düzenlemeden erişim sağla. Yerel migration gerekiyorsa ekle.
- İzinleri ilgili eyleme bağla. Kamera yalnız çekim sırasında, galeri sistem seçicisiyle, bildirim açık kullanıcı eylemiyle. Reddetme, iptal, atlama ve mevcut izin durumları akışı kilitlemez. Desteklenmeyen mesaj/hatırlatma vaatlerini çıkar.
- Mevcut hesaplar tüm turu tekrar görmez. Kayıt/hesap bağlama giriş noktalarında ve davet dönüşünde eksik alanlara erişim olmalı. Sosyal keşfi otomatik açma. Profil sahibini doğrulamadan başka hesaptaki alanları yazma.
- Mevcut Türkçe piksel görsel dilini, erişilebilir alanları, klavye ve geri gezinmeyi koru. İlk kareden görev oluşturmaya geçişi açık tut. Yeni ekranların adımları ilerleme göstergesiyle tutarlı olsun.

## Teslim

Planlama Codex, uygulama Claude Opus 5.5, danışmanlık ve bağımsız son inceleme Claude Fable 5.2. Çalışma yerel pilot. Yayın ve uzak migration ayrı aşamalar. İlgisiz değişiklikleri koru. Tip denetimi, normal giriş üzerinden etkileşim testi, geri/atla/izin reddi ve eski hesap kontrolünü mümkün olduğu ölçüde yürüt.

## Fable 5.2 danışmanlığı sonrası kararlar

- Ülke seçimi kullanıcı adına Kadıköy yazmamalı. Eski veride gerçek bir kullanıcı seçimiyle aynı görünen şehir değerini topluca silme.
- Ülke ve yılı daha önce kaydetmiş mevcut hesaplarda tekrarlama. Sonradan düzenlenen özel ülke alanı cihazlar/hesaplar arasında karışmamalı. Sunucunun kesinleştirdiği yıl yerelde farklı gösterilmemeli.
- Davet ve arkadaşlık kurallarını bu UX diliminde değiştirmiyoruz. Yalnız doğum yılıyla reşitlik doğrulanmış veya flört açılmış gibi bir vaat yok. Tanışma tercihleri gerçekten o özellik kullanılacağı sırada sorulabilir.
- İlk turda bildirim isteğini tutacaksak bu isteğe bağlı bir görev hatırlatması olmalı. Kamera/galeriyi kullanım anında sor. İlk görev yolunda art arda izin isteme.
- Seçilen Crushdot markası ilk turdaki görünür metinlerde kullanılmalı. Teknik kimlikler korunur.

## Uygulanan tasarım

| Ekran | Kullanıcının kararı |
| --- | --- |
| Açılış ve takma ad | Piksel turunu izler veya geçer. Bir takma adla devam eder. |
| Hangi yıl doğdun? | İsteğe bağlı dört haneli yıl. Kaydetmeden önce yılı görüp düzeltebilir. Doğum tarihi veya kesin yaş gösterilmez. |
| Hangi ülkedesin? | Türkçe adla veya ülke koduyla arar. 249 ülke ve bölge arasından seçer ya da atlar. GPS istemez. Seçim özel profildedir ve sonradan kaldırılabilir. |
| Karakter | Kamera, sistem fotoğraf seçicisi veya örnek karakter. Kamera izni yalnız çekim eylemiyle açılır. |
| Görev hatırlatmaları | Bildirimi açar ya da geçer. Sistem iznini reddederse de ilk karesine ulaşır. |
| İlk kare | Karakterini görür. Normal girişte Bugün ekranına, bekleyen daveti varsa davetine döner. |

Hesap bağlama ilk turun sonrasında da gerçekleşebilir. Eski kullanıcıya turu yeniden açmak yerine, hesap ve davet ekranlarında eksik alanları tamamlama seçeneği sunulur. Flört tercihlerini ve keşfe katılımı bu ilk kayıt akışına eklemedik.

## Doğrulama

- Web'de normal ilk açılış, hatalı doğum yılını düzeltme, ülkeyi Türkçe karakter yazmadan bulma, iki alanı da atlayabilme, yeniden açılış, eski profil geçişi ve bekleyen davete dönüş denendi.
- iPhone 14 Pro simülatöründe takma ad, doğum yılı, ülke, örnek karakter, iOS bildirim isteğini reddetme, ilk kare ve yeniden açılış akışı geçti.
- Yerel PostgreSQL uyumlu testte ülke kaydetme/silme, iki hesap arasında erişim yalıtımı ve doğum yılının doğrudan değiştirilmemesi doğrulandı. İstemci eşitlemesi ayrıca iki taklit oturumla denendi.
- Ülkenin cihazlar arasında kalıcı olması için pilot Supabase projesine 20261206_profile_country.sql uygulanması gerekiyor. Fiziksel cihaz ve gerçek hesaplarla uçtan uca deneme bu teslimin dışında kaldı.
- Profil düzenleme ekranından ülke seçme ve kaldırma da eski kullanıcı verisiyle denendi. Son TypeScript ve diff kontrolleri geçti.
- Opus 5.5 kodu yazdı. Fable 5.2 danışmanlığı ve bağımsız incelemesi sonrasında ülke silmenin eşitlenmesi, hesap değişimi sırasında doğum yılının doğru oturuma yazılması ve eski profil formunun yeniden kullanılmaması düzeltildi. Fable son hedefli incelemede açık engel bildirmedi.

## Sonraki cihaz sürümü

Yukarıdaki doğrulama ilk simülatör sürümüne aittir. Arif, devamında profilde yaş ile yılı ve yakındaki kişileri görmek için ayrı konum seçimini istedi. Keşif kotası, piksel kartları ve yenileme kararları aynı klasördeki `2026-12-02-crushdot-harita-konseyi.md` belgesindedir.
