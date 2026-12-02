# Dayko devir dosyası · ChatGPT (orkestratör) için · 2 Aralık 2026

Bu dosya, projeyi yönetmeye ChatGPT'nin (Astra) devam edebilmesi için yazıldı. Claude Code (Opus 5.5) aynı klasörde çalışıyor ve kodu o yazıyor. Sen planlıyorsun ve iş veriyorsun.

## 1. Rol dağılımı (Arif'in kararı)

| Rol | Kim | Ne yapar |
|---|---|---|
| Orkestratör / planlayıcı | ChatGPT (Astra) | Sıradaki işi seçer, plan yazar, Claude'a görev verir, sonucu kontrol eder |
| Kodlayıcı | Claude Code (Opus 5.5) | Kod yazar, derler, simülatörde ve telefonlarda dener, commit eder |
| İnceleyici | Fable 5.2 (Claude'un alt ajanı) | Her dilimden sonra kodu bağımsız inceler |

**Claude'a görev verme:** `docs/tasks/` altına bir `.md` dosyası yaz. Örnek ad: `docs/tasks/2026-12-03-dilim-2.md`. Arif, Claude'a "docs/tasks/… dosyasındaki görevi yap" der. Claude işi bitirince sonucu aynı dosyanın altına **Sonuç** başlığıyla yazar.

**Çakışma kuralı:** Claude çalışırken kod dosyalarına dokunma. Senin yazma alanın `docs/plans/` ve `docs/tasks/`.

## 2. Ürün

- Uygulamanın görünen adı **Dayko**. Şimdilik deneme adı; kod içindeki kimlikler `DayFrame` olarak kalıyor (`src/brand.ts`).
- Tamamlanan görevler, kullanıcının piksel karakteriyle bir kareye dönüşür. Son kare widget'ta görünür.
- Değişmeyecek kurallar:
  - Gerçek fotoğraf **yalnızca partnere** gider. Herkese açık her şey piksel kalır.
  - Karelere beğeni veya yorum yok. Etkileşim Snapchat tarzında, yargısız.
  - Ücretli işlemler (Supabase'in ücretli planı, fal görsel üretimi) Arif onaylamadan açılmaz.

## 3. Şu ana kadar yapılanlar (dal: `dayframe-yeniden-tasarim`, hepsi push edildi)

| Commit | İş |
|---|---|
| e131e7e, b6370a1 | Nokta yükleyici ve boş ekranlarda "nefes alan" noktalar |
| 67c011b | Görünen ad Dayko |
| b00baaa | Noktalardan oluşan açılış animasyonu ve 3 adımlı onboarding |
| b06c1f7 | Fotoğraf → piksel geçişinde DistortionWave dalgası (iOS 17+; eski sürümde ve Hareketi Azalt açıkken eski geçiş) |
| d4b3d45 | **Backend dilim 1:** profiller, kimlik, ücretsiz Supabase projesi |

Hepsi iki telefonda denendi: iPhone 14 Pro ve iPhone 16 Pro.

## 4. Backend durumu

- **Supabase:** org "Dayko Free" (ücretsiz), proje `dayko`, ref `hvcmuxvymnabrcyycskg`, bölge eu-west-1.
  - Ücretsiz proje bir hafta kullanılmazsa duraklar. Panelden tek tıkla geri açılır.
  - Arif'in diğer org'u Pro; orada açılan her proje ayda $10. Oraya proje açma.
- **Proje adresi ve açık anahtar:** `.env.local` içinde (git'e girmiyor). Gizli `sb_secret` anahtarı hiçbir dosyada yok; öyle kalmalı.
- **Supabase MCP'nin yetkisi yalnızca Pro org'u kapsıyor.** Yeni projeye şema, panelin SQL editöründen yüklendi. MCP'yi "Dayko Free" org'una yeniden yetkilendirmek Arif'in işi; yapılırsa sonraki dilimler doğrudan MCP ile yüklenir.
- **Şema:** `supabase/migrations/20261203_social_baseline.sql`
  - `profiles` ve `profile_private` tabloları.
  - Erişim kuralları: kullanıcı yalnızca kendi satırını görür; değiştirebileceği sütunlar tek tek izinli.
  - Yeni kullanıcı gelince profil satırları otomatik açılır.
  - RPC'ler: `set_birth_year` (bir kez yazılır), `delete_my_account`, `is_real_account`; `is_adult` yalnızca sunucu içinden çağrılır.
  - Hiç yayınlanmamış eski iki şema dosyası `supabase/legacy/` altında.
- **Uygulama tarafı:**
  - `src/services/supabase.ts`: tek `ensureSession()` (anonim giriş).
  - `src/services/profileSync.ts`: ad, kullanıcı adı, bio, şehir, ilgi alanları ve piksel karakteri sunucuya yansır. Fotoğraf ve keşfet ayarı **gitmez**.
- **AI fonksiyonları kapalı:** Ücretli AI (fal fotoğraf dönüştürme, görev ayrıştırma) için `EXPO_PUBLIC_AI_FUNCTIONS=1` gerekir; şu an 0. Edge Function'lar henüz yayınlanmadı.
- **Doğrulandı:** İki telefon sunucuda iki ayrı profil satırı açtı. İkincide `arif` kullanıcı adı alınmış olduğu için kullanıcı adı boş kaldı, diğer alanlar kaydedildi.

## 5. Ana plan ve sıradaki işler

Ana plan: `docs/plans/backend-plan.md`. En alttaki "Review … accepted changes" bölümü önceki kısımların üzerine geçer. 9 dilim var:

1. ✅ Proje ve kimlik
2. **Sıradaki:** gerçek ikinci kişi
   - Davet kodu ve linki (`dayko://invite/KOD` veya `dayframe://invite/KOD`).
   - Karşılıklı arkadaşlık; `useFriends()`.
   - Apple ile giriş ve anonim hesabı ona bağlama (`linkIdentity`).
   - Profil okuma kuralını arkadaşları ve istek bekleyenleri kapsayacak şekilde genişlet.
   - Backend açıkken örnek profiller ("Ceren" gibi) gizlenir.
3. Partner ve ortak görev (Realtime)
4. Kareler ve kare gönderme
5. Gerçek mesajlar
6. Partnere gerçek fotoğraf (yeni native build ve izin metni değişikliği gerekir)
7. Push bildirimleri ve arka planda widget güncelleme
8. Hesap silme, engelleme, şikâyet
9. Konum ve gerçek Keşfet algoritması

2 telefonluk pilot için ertelenebilecekler: keşfet puanlaması, istismar önleme limitleri, pg_cron temizliği, bildirim servis uzantısı, dilim 9.

**Arif'in onayını bekleyen kararlar** (önerilen varsayılanlarla ilerleniyor):
- Konum yaklaşık 1 km hassasiyetle tutulur.
- Haritada yabancı görmek ve istek almak 18+; 13–17 yaş yalnızca davetle.
- Partner fotoğrafları 30 gün sonra silinir.
- Ortak kare cihazda üretilir.
- Apple girişi partner bağlantısına kadar isteğe bağlı.

**Arif'ten bekleyen diğer işler:**
- "Bazı fotoğraflarda hata var" dedi; hangi fotoğraflar olduğu ve ekran görüntüsü henüz gelmedi.
- `docs/plans/astra-brief.md`: senden plan görüşü isteyen not. Görüşünü `docs/plans/astra-notes.md` dosyasına yaz.

## 6. Teknik notlar

- **Yığın:** Expo SDK 55, React Native, expo-router, zustand (AsyncStorage), Reanimated 4.
- **iOS:**
  - `ios/` klasörü git'e girmez; prebuild ile üretilir. Native değişiklikler `plugins/` veya `app.json` içine yazılmalı.
  - Hedef sürüm iOS 16.
- **Yerel modül:** `modules/distortion-wave` (MIT lisanslı kütüphane, Swift ve Metal).
- **Derleme araçları:**
  - CocoaPods kullanıcı gem'i olarak kurulu. Çalıştırmak için önce `export PATH=~/.gem/ruby/2.6.0/bin:$PATH`.
  - Metal Toolchain kurulu.
- **Cihazlar:**
  - iPhone 14 Pro: `00008120-0004704E3C68201E`
  - iPhone 16 Pro: `00008140-000E299E0402201C`
  - Bundle id `com.arifbeyler.dayframe`
- **Doğrulama:** `npx --no-install tsc --noEmit` temiz olmalı.
- **Commit kuralları:**
  - Commit edilmeyecekler: `assets/images/samples/*`, `assets/images/local/*`, `.claude/settings.local.json`, `AGENTS.md`, `docs/brand/`, `.env*.local`.
  - `src/pixel/localFrame.ts` skip-worktree durumunda; yerel hali commit edilmez.
- **Güvenlik:** API anahtarı veya şifre hiçbir dosyaya ve sohbete yazılmaz.
