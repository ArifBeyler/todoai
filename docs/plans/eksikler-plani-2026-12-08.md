# Crushdot eksikler planı · 8 Aralık 2026

ChatGPT kotası perşembeye (10 Aralık) kadar kapalı olduğu için bu planı Claude (Fable 5.2) hazırladı. Üç Opus 5.5 alt ajanı çalışma ağacını salt-okunur denetledi (istemci, backend, yayın hazırlığı). Gemini 4 Neon aynı depoyu bağımsız okuyup ikinci görüş verdi; farkları "Gemini'nin ikinci görüşü" bölümünde. Kritik maddeleri ayrıca kendim doğruladım.

Bu belge `docs/tasks/2026-12-04-crushdot-bitirme-plani.md` içindeki sıranın yerine geçmez. O planın bittiğini söylemek için kapanması gereken açıkları sıralar.

## Özet

Özelliklerin çoğu yazılmış ve sunucuya bağlı: etkinlikler, planlar, Crush eşleşmesi, metin mesajları, dört Mola oyunu, widget hediyesi, StoreKit. `tsc` temiz. Sunucuda 42 tablonun hepsinde RLS açık, engelleme ve 18+ kapısı tutarlı.

Eksikler üç yerde toplanıyor:

1. **App Store'un reddedeceği şeyler:** uygulama içinde hesap silme yok, Koşullar ve Gizlilik bağlantısı yok, sohbette şikâyet/engelleme yok, moderatörün içerik kaldıracağı yol yok.
2. **Yedeksiz iş:** 352 dosya commit edilmemiş, son commit 2 Aralık. `.env.production` ignore listesinde değil.
3. **Doğrulanmamış akışlar:** Mola oyunları, widget hediyesi, StoreKit, bildirimden sohbete dönüş için cihazda iki hesaplı kayıt yok.

## Doğrulanan durum

| Alan | Durum | Açık |
| --- | --- | --- |
| Giriş ve ilk kurulum | Bağlı | Google girişi yalnız yerel ayarda açık; EAS üretim ortamında bayrak yok. |
| Bugün | Kısmen | Arkadaşların kareleri gelmiyor, yalnız portreleri (`src/pixel/JournalGallery.tsx:147`). Paylaşıma yanıt akışı yok. |
| Görevler | Kişisel yerel, ortak bağlı | Kişisel görevler yalnız cihazda (`src/state/useTodoStore.ts`). |
| Keşfet · Crush | Kısmen | Kartta yalnız istek gönderme var. Geç, engelle, şikâyet yok (`src/explore/PotentialCrushes.tsx`). |
| Keşfet · Etkinlikler | Bağlı | `EXPO_PUBLIC_LIVE_EVENTS` kapalıysa örnek etkinliklere düşer. |
| Fotoğraf akışı | Yerel | Yalnız kendi cihazındaki paylaşımlar ve örnekler (`src/discovery/frames.ts:142`). Yerel beğeni var (`src/explore/FeedCard.tsx:80`); "beğeni yok" kuralıyla çelişiyor. |
| Harita hikâyeleri | Kısmen | Paylaşma var, silme yok (istemcide de sunucuda da). |
| Mesajlar | Kısmen | Gerçek sohbet yalnız metin ve oyun daveti. Fotoğraf yalnız sunucusuz pilot sohbette. Sohbet içinde şikâyet/engelleme yok (`src/messages/DirectChat.tsx`). |
| Bildirimler | Kısmen | Yalnız yeni mesaj ve Crush önerisi gönderiliyor. Karşılıklı eşleşme, yeni Crush isteği ve etkinlik planı için push yok. |
| Mola oyunları | Bağlı | Cihazda hiç test kaydı yok. |
| Profil ve hesap | Kısmen | **Hesap silme yok.** `delete_my_account` SQL'de var, istemci çağırmıyor. Başkasının sınırlı profili ekranı yok. |
| Pro | Kısmen | StoreKit 2 gerçek. Hak yalnız cihazda doğrulanıyor. Koşullar/Gizlilik düz metin (`app/paywall.tsx:554`). |
| Widget | Bağlı | Uygulama kapalıyken hediye gelişi cihazda kabul edilmedi. Widget adı ve açıklaması hâlâ eski görev ürününü anlatıyor. |
| Türkçe/İngilizce | Bağlı | 2.065 metnin hepsinde İngilizce var; 10–20 ham Türkçe metin kalmış. |

## Dilimler

Her dilim tek oturumda bitecek boyutta. Sıra, önce kaybı önleyen, sonra incelemeyi geçiren, sonra pilotu doğrulayan işlere göre.

### 0 · Depoyu güvene al

- `.gitignore`'a `.env.production`, `AGENTS.md`, `docs/brand/`, `supabase/.temp/`, `.claude/settings.local.json` ekle.
- `assets/images/onboarding/*-photo.jpg` dosyalarının kaynağını kontrol et (12 dosya, 6'sı kullanılmıyor). Gerçek kişi fotoğrafı varsa commit'e girmesin.
- Birikmiş işi şu sırayla commit et: ignore düzeltmesi → Supabase (migration, test, fonksiyon) → yerel modüller, widget, `app.json` → dil ve ilk kurulum → etkinlik ve harita → Crush → mesajlar ve push → oyunlar → Pro ve widget hediyesi → belgeler.
- **Kabul:** `git status` temiz, `tsc` temiz, dal uzak depoya gönderilmiş. Push Arif'in onayıyla.

### 1 · Hesap silme

- Ayarlar → Hesap altında iki adımlı onaylı silme; `delete_my_account` çağrısı, ardından yerel verinin ve widget kaydının temizlenmesi.
- Apple ile bağlı hesaplar için token iptal eden Edge Function (`backend-plan.md` inceleme maddesi 11).
- SQL testi: silinen hesabın etkinlik, plan, mesaj, hikâye, oyun, Crush cevabı, push cihazı ve widget kayıtları gidiyor mu. `odd_rooms.members` ve `mola_rematches` içinde kalan kimlikler temizlensin.
- **Kabul:** iki test hesabından biri silinince diğerinin listelerinden kayboluyor; aynı e-postayla yeniden kayıt olunabiliyor.

**Sonuç · 8 Aralık 2026 (Claude):**

- Yapıldı: Ayarlar → Hesap altında iki adımlı onaylı "Hesabımı sil" (`app/account.tsx`), `deleteAccount` (`src/hooks/useAuth.ts`), İngilizce çeviriler, `20270112_account_deletion_cleanup.sql` migration'ı ve `supabase/tests/20270112_account_deletion.sql` testi.
- Doğrulandı: `tsc --noEmit` temiz; web önizlemesinde kart görünüyor.
- Doğrulanmadı: SQL testi çalıştırılmadı (bu Mac'te Postgres, Docker ve Supabase CLI yok). Migration uzak projeye uygulanmadı. Silme düğmesine gerçek hesapla basılmadı; kabul ölçütü iki hesaplı cihaz turunu bekliyor.
- Kalan: Apple ile bağlı hesaplar için token iptali. Apple anahtarının (.p8, Team ID, Key ID) Supabase gizli değişkenlerine eklenmesini ve giriş sırasında yetki kodunun saklanmasını gerektirir; Arif'in anahtarı sağlaması bekleniyor.

### 2 · Yasal bağlantılar, izin metinleri, yaş

- crushdot.com'da Gizlilik, Koşullar ve Destek sayfaları; Pro ekranında, Ayarlar'da ve kayıt ekranında bağlantı.
- Çelişen izin metinleri: fotoğraf metni "paylaşılmaz" diyor, İngilizcesi paylaşılabileceğini söylüyor. Konum metni "kesin konum gönderilmez" diyor; yaklaşık bölge gönderildiğini açıkça yazsın. Kullanılmayan Face ID açıklaması kalksın.
- `ITSAppUsesNonExemptEncryption` eklensin.
- **Arif kararı:** 13–17 yaş. Önerim uygulamayı 18+ yapmak ve reşit olmayanı kayıtta durdurmak; flört uygulamasında davetle bile olsa inceleme riski yüksek.

### 3 · Sohbette ve kartlarda güvenlik

- Sohbet başlığında şikâyet ve engelleme; tek mesajı şikâyet etme.
- Crush kartında Geç, engelle, şikâyet.
- Oyun koduyla tanışılan yabancıyı şikâyet edebilme (bugün arkadaşlık ya da yakınlık kaydı şart).
- Engeli kaldırma RPC'si ve Ayarlar'da engellenenler listesi.
- Harita hikâyesini silme (RPC + istemci).
- **Kabul:** ikinci hesap engellenince sohbet, öneri, etkinlik ve oyun davetinde görünmüyor; SQL testleri bunu kapsıyor.

**Sonuç · 8 Aralık 2026 (Claude):**

- Yapıldı: sohbet başlığında kalkan düğmesi (engelle / bildir ve engelle; mevcut `relationship_block`/`relationship_report` kullanılır, yeni sunucu kodu gerekmedi). Crush listesinde Geç (yalnız bu telefonda gizler), engelle, bildir (`crush_card_safety`). Ayarlar → Engellenenler ekranı (`my_blocks`, `unblock`). Kendi harita hikâyeni silme (`delete_map_story`). Migration `20270113_safety_controls.sql`, test `supabase/tests/20270113_safety_controls.sql`.
- Doğrulandı: `tsc --noEmit` temiz; web önizlemesinde Engellenenler ekranı ve Ayarlar satırı görünüyor.
- Doğrulanmadı: SQL testi çalıştırılmadı, migration uzak projeye uygulanmadı. Sohbet ve Crush kartındaki düğmeler gerçek hesap ister; ekranda denenmedi. `crush_card_safety` için SQL testi yok (iki eşleşen hesap gerekir).
- Yapılmadı: tek mesajı şikâyet etme (şikâyet tablosuna mesaj alanı eklemek gerekir; şimdilik kişi şikâyet edilir). Oyun koduyla tanışılan yabancıyı şikâyet etme. Geç, sunucudaki ilk üç öneriyi değiştirmez; geçilen kartın yerine yenisi gelmez.

### 4 · Moderatör yolu

- Şikâyet kuyruğunu gösteren yönetici görünümü; hikâyeyi, etkinliği ve profili kaldıran ve hesabı askıya alan `service_role` RPC'leri.
- Yeni şikâyette moderatöre bildirim (e-posta ya da push).
- **Kabul:** bitirme planındaki "moderatör raporu görür, kaldırılan içerik diğer hesaptan kaybolur" turu iki hesapla geçer.
- **Arif kararı:** moderasyon sorumlusu ve iletişim adresi.

### 5 · Ücretli AI ve eski fonksiyonlar

- `stylize-photo` ve `parse-todo` anonim oturumu kabul ediyor; her yeni anonim hesap günlük bütçeyi sıfırlıyor. Gerçek (bağlı) hesap şartı ya da cihaz başına sınır.
- Eski `generate-visual`, `poll-generation`, `process-generation-jobs`, `schedule-generation`, `fal-webhook` hiçbir migration'ın açmadığı tablolara bağlı; ikisi gizli anahtar yokken açık kalıyor. Yayınlanmasın; istemcideki çağrılar (`falService.ts`) ve ölü ekranlar (`app/ai-assistant.tsx`, `app/stats/*`, `app/visual/[id].tsx`, `frequency.tsx`) kaldırılsın.
- **Arif kararı:** fotoğraf akışı pilotta sunucuya mı bağlansın, gizlensin mi; yerel beğeni kaldırılsın mı. Önerim pilotta gizlemek ve beğeniyi kaldırmak.

### 6 · Bildirimler

- Karşılıklı eşleşme, yeni Crush isteği ve etkinlik planı için push; `pushPayload.ts` ve `RemoteAlerts` bunları açsın.
- APNs ortamı istemciden geliyor ve widget hedefi `development` olarak sabit (`targets/dayframe-widget/expo-target.config.js:13`). TestFlight derlemesinde üretim ortamı doğrulansın.
- Geçersiz widget token'ları ve eski `dm_push_outbox` satırları temizlensin.
- **Kabul:** fiziksel cihazda her bildirim türü doğru ekranı açıyor.

**Sonuç · 8 Aralık 2026 (Claude):**

- Yapıldı: yeni tanışma isteği, isteğin kabul edilmesi ve etkinliğe katılım için push (`20270114_social_push.sql`, `dispatch-notifications`). Dokununca: istek → Mesajlar sekmesi (bekleyen istekler orada), kabul → sohbet, etkinlik → `/events/plans`. Bildirim metninde isim yok. Ayarlar → Arkadaşlık istekleri artık sunucudaki `notify_requests` alanını yazıyor (önceden yalnız telefonda kalıyordu). Yalnız yeni sürümü kuran cihazlar bu bildirimleri alır (`register_social_device`).
- Widget push ortamı artık `__DEV__` yerine uygulamanın imza profilinden okunuyor (`src/notifications/apnsEnvironment.ts`). Widget hedefindeki `aps-environment: development` dağıtım imzasında Xcode tarafından üretime çevriliyor; bu yüzden dokunulmadı, TestFlight'ta doğrulanmalı.
- Temizlik: 7 günden eski biten push satırları ve 30 günden eski bildirim kayıtları her gece siliniyor; APNs'nin reddettiği widget token'ı temizleniyor. Geçersiz mesaj token'ları zaten siliniyordu.
- Doğrulandı: `tsc --noEmit` temiz; web önizlemesinde Ayarlar'da iki bildirim anahtarı görünüyor.
- Doğrulanmadı: migration uzak projeye uygulanmadı, `supabase/tests/20270114_social_push.sql` çalıştırılmadı, `dispatch-notifications` yeniden yayınlanmadı. Hiçbir bildirim cihazda denenmedi.

### 7 · Mesajda fotoğraf

- Özel depolama kovası, gönderen ve alıcıyla sınırlı erişim, konum verisinin silinmesi, yarım yükleme ve hesap silme temizliği, tekrar denemede tek mesaj.
- **Arif kararı, bu dilimin önkoşulu:** gerçek fotoğraf kime gidebilir. 2 Aralık kararı "yalnızca partnere"; 5 Aralık'ta "fotoğraf gönderme açık olsun" denildi ama kapsam söylenmedi.

### 8 · Test ve altyapı

- Testsiz kalan riskli RPC'ler: `delete_my_account`, anonim widget RPC'leri, harita hikâyeleri, mesaj okundu ve push kuyruğu, `nearby_block`.
- 13 migration dosyasının tarihi bugünden ileride (20261209–20270111). CLI'ın üreteceği yeni dosya bunların önüne düşer. Elle numaralandırmaya devam kuralı yazılsın ya da dosyalar yeniden adlandırılsın.
- Migration'lardaki sabit üretim adresi (`20261212`, `20261222`) yerel ve dal veritabanlarını üretime bağlıyor; ayara taşınsın.
- `package.json`'a `typecheck` ve SQL testlerini çalıştıran betik; `tsc` ve SQL testleri için GitHub Action.

**Sonuç · 8 Aralık 2026 (Claude):**

- Migration adları: dosyalar yeniden adlandırılmadı. Canlı veritabanı migration'ları sürüm numarasıyla kaydettiği için ad değişikliği geçmişi bozardı. Bunun yerine elle numaralandırma kuralı `supabase/README.md`'ye yazıldı ve `npm run check:migrations` eklendi (geçersiz ad, tekrar eden önek, eşsiz test ve CI'da yeni dosyanın eskilerin önüne düşmesi reddedilir).
- Sabit üretim adresi: `20270115_dispatch_url.sql` gönderim adresini Vault'taki `crushdot_dispatch_url` sırrından okuyor. Canlıda ilk çalıştırmada bugünkü adresle doluyor; dal ve yerelde değiştirilebilir ya da silinebilir. Eski iki migration'a dokunulmadı.
- Betikler: `npm run typecheck`, `npm run check:migrations`, `npm run test:sql` (psql ve `DATABASE_URL` ister, canlıya karşı çalıştırılmamalı).
- CI: `.github/workflows/ci.yml`, tür denetimi + migration denetimi ve geçici yerel Supabase üzerinde 29 SQL test dosyası. `supabase/config.toml`'a yerel `project_id` eklendi.
- Doğrulandı: tür denetimi temiz; migration denetimi geçiyor ve geçmişin önüne eklenen bir dosyayı reddediyor.
- Doğrulanmadı: CI hiç çalışmadı (dal push edilmedi). Migration'ların temiz bir veritabanına baştan uygulanıp uygulanmadığı ve SQL testlerinin geçip geçmediği ilk CI koşusunda görülecek; ilk koşunun kırmızı çıkması olası.
- Yapılmadı: listede kalan riskli RPC'lerin testleri (anonim widget RPC'leri, mesaj okundu, push gönderimi, `nearby_block`). `delete_my_account`, engelleme ve hikâye silme testleri dilim 1 ve 3'te yazıldı.

### 9 · İki hesaplı cihaz turu ve yayın adayı

Kayıt bekleyen kabuller, sırayla:

1. Widget hediyesi uygulama açılmadan ana ekrana düşüyor.
2. Etkinlik → Planlarım → iki günlükte aynı kare, yeniden açılışta korunuyor.
3. Bildirimden doğru sohbete dönüş; şikâyet ve kaldırma.
4. Dört Mola oyunu, sohbetten davet ve rövanş.
5. İlk buluşma akışı (`mola-sohbet-ve-ilk-bulusma.md` §4), üçüncü hesapla görünürlük.
6. StoreKit sandbox satın alma, iptal, geri yükleme. Ürün kimlikleri kodda haftalık ve yıllık; `PREMIUM-PLANI.md` aylığı da sayıyor.
7. Büyük yazı, VoiceOver, Hareketi Azalt.

Ayrıca: EAS `projectId` hâlâ yer tutucu, `GOOGLE_AUTH` üretim ortamında yok, davet bağlantıları `dayframe://` kullanıyor, widget adı eski ürünü anlatıyor.

### 10 · Belgeler

- `CLAUDE.md`, `AGENTS.md` ve `docs/HANDOFF-CHATGPT.md` 2 Aralık'taki DayFrame/Dayko pilotunu anlatıyor. Crushdot'un bugünkü hâline göre yeniden yazılsın.
- `docs/APP-REVIEW.md` ayrı Harita sekmesinden söz ediyor; harita Keşfet'in içinde.
- `TEST-MATRISI.md` başlığı ve eksik alanları (Mola, StoreKit, hesap silme, widget hediyesi, kolaj).

## Gemini'nin ikinci görüşü

Gemini 4 Neon depoyu yalnız dosya okuyarak inceledi (komut çalıştırmadı). Hesap silme, yasal bağlantılar, sohbette ve Crush kartında şikâyet/engelleme, moderatör yolu, mesajda fotoğraf, izin metni çelişkisi ve cihaz turu konusunda aynı sonuca vardı. Ek olarak şunları buldu; ilk beşini kaynakta doğruladım, ilgili dilime eklendi sayılır.

| Bulgu | Dilim | Durum |
| --- | --- | --- |
| Pro ekranındaki "haftalık", "yıllık", "% tasarruf" metinleri yerel modülde Türkçe sabit; İngilizce arayüzde de Türkçe çıkıyor (`modules/crushdot-store/ios/CrushdotStoreModule.swift:56-69`). Deneme süresi etiketi hiç üretilmiyor. | 9 | Doğrulandı |
| Widget push ortamı `__DEV__` ile seçiliyor (`src/pixel/widgetInstallation.ts:143`). TestFlight'ta doğru; Xcode'dan kurulan Release derlemesinde yanlış ortama kaydolur. Mesaj push'u doğru okuyor. | 6 | Doğrulandı |
| Canlı modda harita boşken Kadıköy örnek kartı önizlemesi çıkıyor (`src/discovery/MapControls.tsx:272`). Ayarlar'da "pilot" yazısı ve boş görevde üretilen örnek istatistik de var. | 5 | İlki doğrulandı |
| Yardım ekranı "Crushdot şifre kullanmaz" diyor (`app/account-help.tsx:14`); inceleme hesapları parolayla giriyor. | 2 | Doğrulandı |
| AI bütçesi Pro ayrımı yapmadan her hesaba Pro tavanını veriyor (`supabase/functions/_shared/budget.ts`). | 5 | Doğrulandı |
| `20261227`, `20261228` migration'ları ve güncel `dispatch-notifications`, `parse-todo` canlıya uygulanmamış olabilir (`docs/tasks/2026-12-04-crushdot-akis-eslesme.md:78`). Mola migration'larının canlı durumu da belirsiz. | 8 | Doğrulanmadı; uzak veritabanına bakılmadı |
| Ayarlar'daki istek bildirimi anahtarı sunucuya bağlı değil (`app/settings.tsx:253`). | 6 | Doğrulanmadı |
| Sohbet gerçek zamanlı değil, 4–10 saniyede bir sorguluyor. | Pilot sonrası | Doğrulanmadı |
| `backend-plan.md` Expo Push ve geohash anlatıyor; kod doğrudan APNs ve 0,05° ızgara kullanıyor. `PREMIUM-PLANI.md` üç plan ve RevenueCat diyor; kod iki plan ve yerel StoreKit 2. Akış görev belgesi üçüncü sekmeye Akış diyor; kodda Mola. | 10 | Belge çelişkisi |
| `eas.json` içinde `submit.production` boş. | 9 | Doğrulanmadı |

Gemini sırada hesap silme ile yasal bağlantıları tek dilimde birleştirip en başa koyuyor ve commit'leri altıncı sıraya bırakıyor. Commit'leri başta tutuyorum: 352 dosyalık işin tek kopyası bu diskte.

## Arif'in vermesi gereken kararlar

1. 13–17 yaş tamamen kapansın mı (öneri: evet, 18+).
2. Mesajda gerçek fotoğraf kime açık; ilk sürümde mi, sonrakinde mi.
3. Fotoğraf akışı pilotta bağlansın mı gizlensin mi; beğeni kaldırılsın mı.
4. Pro: haftalık + yıllık mı, aylık da mı; deneme süresi olacak mı; hareketli kare yerel animasyon olarak satılsın mı.
5. Moderasyon sorumlusu ve destek adresi.
6. Yasal sayfaların crushdot.com'da yayınlanması.
7. Dalın uzak depoya gönderilmesi.
8. Paket kimliği `com.arifbeyler.dayframe` ve `dayframe://` şeması mağazada böyle mi kalsın.
9. TestFlight öncesi Supabase ücretli plana geçilsin mi (ücretsiz proje bir hafta kullanılmazsa duraklıyor).

## Çalışma düzeni (perşembeye kadar)

Planlama ve sıra: Claude (Fable 5.2), ikinci görüş Gemini. Kod: Opus 5.5 alt ajanı. İnceleme: Fable 5.2. Perşembe günü ChatGPT döndüğünde bu belge ve `docs/tasks/` altındaki sonuçlar devir kaynağıdır.

Karar beklemeyen dilimler: 0 (push hariç), 1, 3, 6, 8, 10. Karar bekleyenler: 2 (yaş, yasal sayfalar), 4 (sorumlu), 5 (akış), 7 (fotoğraf kapsamı).
