# Dayko · E-posta ve Google girişi

Arif, iki test iPhone’unda aynı Apple hesabını kullanıyor. Dayko’daki Apple seçeneğine e-posta ve Google ekle. Ayarlar > Hesap ve davet ekranlarında erişilebilir olsun. Mevcut anonim Dayko hesabını bağlama ve daha önce açılmış hesaba giriş yapma ayrı işlemler. [Dilim 2](2026-12-02-dilim-2.md) üstüne çalış.

## Akış

- **E-posta ile devam et:** Gmail dahil geçerli e-posta adreslerini kabul et. Canlı Dayko Free özel SMTP olmadan varsayılan şablonları kullanıyor ve bunlar düzenlenemiyor. Bu nedenle e-postadaki tek kullanımlık bağlantıyı kullan. İlk kez bağlayan anonim kullanıcının Supabase UUID’sini `updateUser({email})` ve doğrulama bağlantısıyla koru. Var olan hesaba giriş için ayrı seçim ve açık geçiş onayı kullan. `dayframe://auth-callback` izin listesine eklendi. PKCE kodunu bu rotada işle ve girişten önceki daveti geri aç. Bağlantının aynı telefonda açılması gerektiğini bildir. Hata ve iptalde oturum ve bekleyen davet korunsun. [Supabase e-posta](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Anonim kullanıcı yükseltme](https://supabase.com/docs/guides/auth/auth-anonymous)
- **Google ile devam et:** iOS’ta mevcut Expo WebBrowser ile PKCE OAuth ve `dayframe://auth-callback` dönüşü. Anonim Dayko hesabına önce Google kimliğini bağla. Kimlik başka hesabınsa açık onayla var olan hesaba geç. Google, uzak sağlayıcı doğrulanınca etkinleştirilebilir olsun. [Supabase Google girişi](https://supabase.com/docs/guides/auth/social-login/auth-google)
- Mevcut arkadaşlık oturum kontrolünü tekrar kullan. Apple, Google ve doğrulanmış e-posta kimliklerini yeni bir migration ile sunucuda kabul et. Anonim veya doğrulanmamış hesap hiçbir sosyal yazım yapamamalı. İstemci metinleri ve kontrolleri açık akışları yansıtsın. Aktif hesap değişirse bir önceki hesabın profil alanları ve arkadaş önbelleği taşınmasın.
- **Uzak çalışma orkestratörde.** Supabase Dayko Free kullanılır. E-posta teslimatı ve Google OAuth ayarları doğrulanacak. Paylaşılan kimlik bilgileri ve ücretli servis kullanma. Google Client Secret veya SMTP parolası repoya ya da sohbet çıktısına yazılmaz.
- iOS’ta Auth SDK’nın `Math.random()` ve `plain` PKCE yedeğine düşmesini engelle. Gerekirse Expo SDK uyumlu `expo-crypto` ile güvenli rastgelelik ve SHA-256 sağla. E-posta gönderimi `email_address_not_authorized` ile reddedilirse pilot kısıtını Türkçe göster.

## Kabul

- TypeScript, e-posta doğrulama / mevcut hesaba geçiş, Apple regresyonu, eski ve yeni kullanıcı kimliği, davet korunumu, doğrulanmamış hesabın RPC reddi. PostgreSQL için somut erişim testi ekle veya mevcut testi genişlet. Yöntemler hazır olduğunda iki telefonda ayrı Dayko hesaplarının birbirini davet etmesi doğrulanacak.
- Claude Code kodu yazar, bağımsız inceleme yaptırır, yerel commit kimliği ve gerçek test durumunu **Sonuç** altında kaydeder. Supabase yapılandırması ve fiziksel doğrulama ayrı kaydedilir.

## Sonuç

### Orkestratörün doğruladığı son durum

- `6b337f3` e-posta bağlantısı ve Google girişini, `2a7ab52` iOS için güvenli PKCE S256 desteğini ekledi. TypeScript ve PostgreSQL 17 kimlik kabul betiği geçti. Yerel web’de e-posta akışı Gmail adresini kabul etti.
- `20261205_email_google_identities.sql` migration’ı **Dayko Free → dayko** projesine uygulandı. `dayframe://auth-callback` izin listesinde. Canlı sağlayıcılar Apple, e-posta ve Google. E-posta doğrulaması ve manuel kimlik bağlama açık. Google OAuth başlangıcı doğru Supabase dönüş adresiyle Google’a yönleniyor.
- Ayrı Google Cloud projesinde pilot OAuth istemcisi yapılandırıldı. Arif’in verdiği Gmail hesabı tek pilot test kullanıcısı. Dayko geçici marka adı ve Google uygulaması test modunda.
- Alan adı veya ücretli hizmet alınmadı. Arif bu aşamada Google pilotunu yeterli buldu. E-posta bağlantıları Supabase’in varsayılan SMTP hizmetiyle yalnız proje ekibi adreslerine gönderilebilir.
- `EXPO_PUBLIC_GOOGLE_AUTH=1` ile imzalı iOS Release derlendi. iPhone 14 Pro ve iPhone 16 Pro’ya kuruldu ve iki cihazda `dayframe://account` bağlantısıyla başarıyla başlatıldı. Gerçek Google hesap seçimi ve iki ayrı kullanıcı arasındaki cihaz kabulü ayrıca yapılacak.
- Fiziksel kabul denemesinde Hesap ekranı iki iPhone’da yeniden açıldı. Canlı Supabase kontrolünde Apple ve Google kimlikleri doğrulanmış olarak aynı Dayko kullanıcısına bağlıydı. Davet ve kabul edilen arkadaşlık sayaçları sıfırdı. İki ayrı profil oluşturulunca davet testine devam edilecek.
- Arif’in yönlendirmesiyle Dayko Free Auth panelinde iki ayrı doğrulanmış test hesabı oluşturuldu. Her ikisi canlı Auth API’sinden parolayla oturum açtı. Davet öncesi profil izolasyonu, kendi kodunun reddi, ikinci hesabın daveti kabul etmesi, kodun ikinci kullanımının reddi, iki tarafta tek arkadaşlık, özel profil alanlarının gizliliği ve yeniden oturum açınca arkadaşlığın kalması geçti. Test hesapları ve aralarındaki arkadaşlık pilot projede duruyor. Fiziksel uygulamadaki giriş akışı e-posta bağlantısı kullanıyor. Parolayla yapılan bu test canlı Auth ve API kapsamındaydı.
- **Fiziksel cihaz kabulü · 2 Aralık 2026.** `2a7ab52` kaynaklı, ayrı paket kimliği taşıyan imzalı DayFrame QA derlemesi aynı iki mock hesapla açıldı. XCTest, iPhone 14 Pro’da uygulamanın **Davet oluştur** düğmesine bastı. O davetin bağlantısı iPhone 16 Pro’da açıldı, XCTest **Daveti kabul et** düğmesine bastı ve göndereni arkadaş listesinde gördü. 14 Pro’da arka plandan dönünce alıcı göründü. Her iki cihazda uygulamayı kapatıp açınca arkadaş listesi korundu. Canlı Dayko Free’de tek kabul edilmiş karşılıklı kayıt ve davetin kullanılmış olduğu doğrulandı.
- Gönderenin arkadaş ekranı kesintisiz açık bırakılınca liste kendiliğinden yenilenmedi. Arka plandan dönüşte ve yeniden açılışta güncel liste geldi. QA derlemesinin oturum açma adımı test hesabı için özeldi. Kullanıcıya ait kurulu uygulama ve oturumlar ayrı kaldı. QA kopyaları iki telefonda bırakıldı.

### Uygulayıcının devir anındaki durumu

**Commit:** `6b337f3`, dal `dayframe-yeniden-tasarim`, `9c747f3` üstünde. Push yapılmadı. Bu görev dosyası, `AGENTS.md` ve `docs/brand/` commit dışında bırakıldı.

### Yapılanlar
- **İstemci PKCE:** `src/services/supabase.ts` içinde `flowType: "pkce"`. E-posta ve Google aynı dönüş adresini kullanır: `dayframe://auth-callback` (`src/social/authLink.ts`).
- **E-posta bağlama:**
  - Varsayılan şablonla tek kullanımlık bağlantı gider; sayısal kod yok.
  - Anonim hesap `updateUser({email}, {emailRedirectTo})` ile bağlanır, böylece UUID aynı kalır.
  - E-posta başka hesaptaysa (`email_exists`) kullanıcıya açık onay sorulur, ardından ayrı giriş bağlantısı gider.
- **Var olan hesaba giriş:** ayrı seçimdir ve onay ister. `signInWithOtp` bağlantısı `shouldCreateUser: false` ile gider; yeni hesap açmaz.
- **Gönderim ekranları:** gönderildi, yeniden gönder (60 sn bekleme), farklı e-posta, hız sınırı, hesap bulunamadı ve geçersiz adres durumları Türkçe. "Bağlantıyı bu telefonda aç" uyarısı var.
- **Geri dönüş rotası (`app/auth-callback.tsx`):**
  - Kodu bu telefonda takas eder.
  - Bekleyen davet varsa `/invite/KOD` açılır; yoksa isteğin başladığı ekrana döner.
  - Hata parametreleri sorgu (`?`) ve parça (`#`) içinden okunur.
  - Hata ve iptalde oturum ve bekleyen davet olduğu gibi kalır.
- **Google:**
  - `EXPO_PUBLIC_GOOGLE_AUTH=1` ve iOS dışında görünmez.
  - Önce `linkIdentity` + `WebBrowser.openAuthSessionAsync` çalışır.
  - `identity_already_exists` gelirse açık onaydan sonra `signInWithOAuth` ile mevcut hesaba geçilir.
  - Doğrudan "Google ile giriş" düğmesi bilerek yok: Google OAuth'ta "hesap açma" kapatılamıyor, boş yeni hesap yerel profili silebilirdi.
- **Verifier koruması:** başarısız gönderim, Google iptali veya hatası gelen kutusundaki son e-posta bağlantısının PKCE verifier'ını geri yükler.
- **Hesap değişimi:** profil `reconcileProfileOwner` ile sunucudan gelir. Arkadaş önbelleğini `SocialSync` temizler (Dilim 2 mekanizması).
- **Ekranlar:**
  - Ayarlar > Hesap > "Hesap bağlantısı" yeni `/account` ekranını açar.
  - Davet ekranları Apple + Google + e-posta içeren `AccountConnect` kartını kullanır. Apple akışı değişmedi.
- **İstemci gerçek hesap kontrolü** (`useIsRealAccount`) sunucuyla aynı: anonim değil ve şunlardan biri var:
  - Apple veya Google kimliği,
  - ya da e-posta kimliği + `email_confirmed_at`.
- **Migration `20261205_email_google_identities.sql`:**
  - Yalnız `require_real_account()` yeniden tanımlanır. Dilim 2 dosyası değişmedi.
  - JWT ve `auth.users` ikisi de anonim olmamalı.
  - Apple veya Google kimliği, ya da doğrulanmış e-posta kimliği gerekir.
  - Telefon, doğrulanmamış e-posta, bekleyen e-posta değişikliği ve eski anonim JWT reddedilir.
- **Erişim testi `supabase/tests/20261205_identity_access.sql`** şunları kapsar:
  - Ret: doğrulanmamış hesap, anonim, eski JWT, yalnız telefon.
  - Kabul: Apple regresyonu, Google ve e-posta arasında davet oluşturma ve kabul.
  - Anonimden e-postaya geçişte aynı UUID ve profil satırı.
  - Yardımcının istemciye kapalı olduğu.

### Test durumu
- `npx --no-install tsc --noEmit`: **geçti**.
- SQL testleri **çalıştırılmadı.** Yerelde psql, Supabase CLI veya Docker yok; uzak projeye dokunulmadı.
- Web ve cihaz testi **yapılmadı.**
- Yeni rotalar için `Href` dönüşümü kullanıldı: `.expo/types` typed-routes dosyası `expo start` olmadan yenilenemedi, dev sunucusu da onay istedi.
- **Bağımsız inceleme:** kritik veya yüksek bulgu yok. Düzeltilen bulgular:
  - Orta: başarısız gönderim verifier'ı siliyordu.
  - Orta: Google "geçiş" düğmesi yeni hesap açabiliyordu.
  - Düşük: `#` parçasındaki hata okunmuyordu.
  - Düşük: aynı hesaba girişte yanlış metin çıkıyordu.
  - Düşük: istemcide e-posta kontrolü `app_metadata` üstünden de geçiyordu.
- Kabul edilen risk: "bu e-postanın hesabı var" sorusu, e-postanın kayıtlı olup olmadığını belli ediyor. Spesifikasyonun gereği.

### Orkestratörde kalanlar (dokunulmadı)
- **Migration ve test:** uzakta `20261205` migration'ı, ardından test betiği.
- **Supabase Auth ayarları** şunları gerektirir:
  - E-posta doğrulaması ("Confirm email") **açık** kalmalı; migration buna güveniyor.
  - Secure email change ayarı ve anonim girişin açık olduğu kontrol edilmeli.
  - Manuel kimlik bağlama (Google `linkIdentity` için) açık olmalı.
  - Dayko Free e-posta gönderim limiti çok düşük; yeniden gönderme sık takılabilir.
- **Google:** sağlayıcı ve istemci kimliği doğrulanınca build ortamında `EXPO_PUBLIC_GOOGLE_AUTH=1` verilir.
- **Cihazda doğrulanacaklar:**
  - GoTrue'nun anonim kullanıcıda `email_change` bağlantısını PKCE `?code=` ile `dayframe://auth-callback`'e döndürmesi ve onaydan sonra `email` kimlik satırını oluşturması (SQL testi bunu varsayıyor).
  - `updateUser` için var olan e-posta hata kodunun `email_exists` olması.
  - Google çakışma kodunun `identity_already_exists` olması.
- **İki telefon:** şu an ikisi de aynı Apple hesabındaysa, ikinci telefonun ayrı hesap açabilmesi için uygulamanın silinip yeniden kurulması gerekir. Böylece yeni anonim hesap oluşur, ardından e-postayla bağlanır. Bağlı bir hesaptan "yeni boş hesap açma" akışı bu görevde yok.

### Takip: güvenli PKCE (commit `2a7ab52`)
- **Sorun:** auth-js, Hermes'te `crypto` yokken Math.random verifier ve `plain` challenge'a düşüyordu.
- **Kurulum:** `expo-crypto ~55.0.19`, `npx --no-install expo install` ile kuruldu.
- **Uyumluluk katmanı (`src/services/cryptoShim.native.ts`):**
  - `supabase.ts` içinde istemciden önce yüklenir.
  - Yalnız eksik olanı ekler: `crypto.getRandomValues` (native CSPRNG), `crypto.subtle.digest('SHA-256')` ve gerekirse UTF-8 `TextEncoder`.
  - Expo winter runtime'ı `TextDecoder`'ı kuruyor, `TextEncoder`'ı kurmuyor (`node_modules/expo/src/winter/runtime.native.ts` kaynağından doğrulandı).
  - Web'de `cryptoShim.ts` boş kalır, böylece tarayıcının WebCrypto'su korunur.
- **Hata mesajı:** `email_address_not_authorized` artık Türkçe açıklanıyor ("pilotta yalnız izin verilen adreslere bağlantı gidiyor").
- **Test:** `tsc` geçti. Cihazda doğrulanmadı.
- **Codex için:** expo-crypto native modül olduğu için yeni Pod kurulumu ve derleme gerekiyor. Cihazda konsolda "WebCrypto API is not supported" uyarısının çıkmadığı kontrol edilmeli.
- Migration'a, `ios/` klasörüne, `.env.local`'e ve uzak ayarlara dokunulmadı.

### İzin engelleri
- `git rm src/social/AppleConnect.tsx` onay istedi. Dosya artık hiçbir yerden kullanılmıyor ama silinmedi.
- `npx expo start` (typed-routes üretimi) onay istedi.
- Python ile toplu düzenleme onay istedi; aynı değişiklikler Edit aracıyla yapıldı.
