# DayFrame devir notu · 2 Aralık 2026

GitHub deposu `ArifBeyler/todoai`, pilot dalı `main`. Claude Code’da bu repoyu aç ve çalışmaya bu klasörden devam et. Mevcut fiziksel test cihazı iPhone 14 Pro.

## Ürün ve tasarım

- DayFrame, tamamlanan görevleri kullanıcının piksel karakteriyle sahneye dönüştürür. Son kare WidgetKit widget’ında görünür.
- Bugün ekranı koyu üst alan, seçilebilir kare şeridi ve açık renkli büyük kart kullanır. Harita düğmesi ve siyah alt çubuktaki Keşfet sekmesi aynı haritayı açar. Odak kaldırıldı. Takvim mevcut.
- Keşfet pilotu tek telefon içindir. Kadıköy’de üç örnek profil bulunur. Piksel işareti veya alttaki kişi seçilince büyük görselli etkinlik kartı açılır. İstek durumu kişi başına AsyncStorage’da tutulur. Gerçek kişilere teslimat, karşılıklı arkadaşlık veya sohbet ayrı ürün çalışmalarıdır.

## Kodun başlangıç noktaları

- `app/(tabs)/_layout.tsx` ve `src/discovery/ExpandingMap.tsx` aynı haritayı iki giriş arasında taşır.
- `src/discovery/FrameMap.native.tsx` iOS haritasını, `FrameMap.tsx` web haritasını, `MapControls.tsx` kartı ve seçimleri yönetir. Örnekler `frames.ts` içinde, istek akışı `useFriendRequest.ts` içinde.
- `app/(tabs)/home.tsx`, `src/pixel/JournalGallery.tsx` ve `src/components/CustomTabBar.tsx` onaylanan gezinme ve görsel düzeni içerir. Tasarım kaynağı `.agents/skills/ui-ux-pro-max/SKILL.md` proje içinde bulunur.

## Çalıştırma ve doğrulama

Projede Expo SDK 55, React Native ve Expo Router kullanılır. Temiz bir klonda proje kökünde:

```sh
npm ci
npx --no-install tsc --noEmit
npm run web
```

iOS projesi Expo yapılandırmasından üretilir. Xcode ve CocoaPods bulunan bir Mac’te `npx expo prebuild --platform ios` çalıştır. Ardından `ios/DayFrame.xcworkspace` dosyasını aç, DayFrame şemasını ve test cihazını seç. Fiziksel kurulumda uygulama ve widget için yetkili Apple geliştirme hesabı ile imzalama gerekir. Widget kaynakları `targets/dayframe-widget` altında, yerel proje düzenlemeleri `plugins` altında bulunur.

Son akışı denemek için Keşfet’te Deniz’in Moda’daki piksel işaretini aç. Karttan arkadaşlık isteği gönder. Kapatıp Ece’yi seç ve yeniden açılışta Deniz’in bekleyen isteğini kontrol et. Mevcut test kapsamı `TEST-MATRISI.md` dosyasında. Bir sonraki tasarım değişikliğini Arif’in cihazdaki geri bildirimi belirleyecek.
