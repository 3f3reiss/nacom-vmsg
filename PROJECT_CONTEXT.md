\## 2026 App Shell GÃ¼ncellemesi

\- Sohbet kabuÄŸu daha belirgin bir navigation katmanÄ±na taÅŸÄ±ndÄ±.

\- Sidebar alt profil bloÄŸu kaldÄ±rÄ±ldÄ±; ana odak konuÅŸmalar, favoriler, private search ve kilitli sohbet kÄ±sayollarÄ± oldu.

\- Sol Ã¼st hamburger menÃ¼ ile `Profil`, `Ayarlar` ve `Nacom Pass` eriÅŸimi tek merkezde toplandÄ±.

\- Desktop tarafÄ±nda chat alanÄ± kapalÄ± / welcome state ile baÅŸlayabiliyor; kiÅŸi seÃ§ildiÄŸinde aktif thread gÃ¶rÃ¼nÃ¼mÃ¼ aÃ§Ä±lÄ±yor.

\- Aktif sohbet yeniden kapatÄ±lÄ±p kapalÄ± duruma dÃ¶nebiliyor.

\- Kilitli sohbetler iÃ§in UI-only, oturum bazlÄ± parola modal akÄ±ÅŸÄ± eklendi.

\- Bu locked chat akÄ±ÅŸÄ± kalÄ±cÄ± backend lock storage kullanmaz; gelecekte gerÃ§ek parola mantÄ±ÄŸÄ± baÄŸlanabilecek ÅŸekilde hazÄ±rlanmÄ±ÅŸtÄ±r.

\# PROJECT\_CONTEXT.md



\## Proje Özeti



\- \*\*Proje adı:\*\* NACOM.VMSG

\- \*\*Amaç:\*\* WhatsApp / Telegram benzeri, modern, premium hissiyatlı, gerçek zamanlı mesajlaşma uygulaması geliştirmek.

\- \*\*Kullanıcı deneyimi hedefi:\*\* 

&#x20; - Hızlı ve akıcı mesajlaşma

&#x20; - Premium görsel dil

&#x20; - Mobil ve masaüstünde ürün seviyesinde deneyim

&#x20; - Gizlilik odaklı kullanıcı keşfi ve istek-onay akışı

&#x20; - Premium üyelik sistemi (Nacom Pass) ile farklılaştırılmış deneyim



\## Teknoloji Stack



\### Frontend

\- Next.js (App Router)

\- React

\- TypeScript

\- Tailwind CSS



\### Backend

\- Supabase Auth

\- Supabase Realtime

\- Supabase RPC / SQL migrations



\### Database

\- PostgreSQL (Supabase)



\### Kullanılan önemli kütüphaneler

\- Framer Motion

\- next/navigation

\- PowerShell / npm / git / Vercel deploy akışı

\- Google OAuth entegrasyonu

\- Supabase Storage (`avatars` bucket)



\## Proje Yapısı



\### Ana klasörler

\- `app/`

&#x20; - App Router sayfaları

&#x20; - `app/auth/callback/page.tsx` → Google OAuth callback sayfası

&#x20; - `app/chat/page.tsx` → chat girişi

&#x20; - `app/globals.css` → global tasarım, responsive ve shell kuralları

\- `components/`

&#x20; - `components/auth/` → auth ekranı

&#x20; - `components/chat/` → chat ekranı, sidebar, header, composer, message list, settings, Nacom Pass modal

&#x20; - `components/providers/` → app preferences provider

&#x20; - `components/ui/` → brand mark, avatar, toast/notice gibi ortak UI parçaları

\- `lib/`

&#x20; - `lib/supabase.ts` → Supabase client (kritik, bozulmamalı)

&#x20; - `lib/app-types.ts` → temel tipler

&#x20; - `lib/translations.ts` → Türkçe default, İngilizce opsiyon

&#x20; - `lib/nacom-pass.ts` → premium görünüm / tier yardımcıları

&#x20; - `lib/error-utils.ts` → okunabilir hata mesajları

&#x20; - `lib/profile-utils.ts` → profil senkronu / yardımcı işlemler

\- `supabase/migrations/`

&#x20; - private messaging foundation

&#x20; - privacy-first chat requests

&#x20; - Nacom Pass backend migration



\### Önemli dosyalar ve görevleri

\- `components/chat/chat-screen.tsx`

&#x20; - projenin ana davranış katmanı

&#x20; - state, message loading, realtime, optimistic UI, mobile inbox/thread view

\- `components/chat/chat-sidebar.tsx`

&#x20; - sohbet listesi, private search, request bölümü, profil footer

\- `components/chat/chat-header.tsx`

&#x20; - seçili konuşma üst alanı

\- `components/chat/message-list.tsx`

&#x20; - mesaj kümeleri, bubble render, pending/failed sunumu

\- `components/chat/composer.tsx`

&#x20; - mesaj yazma / gönderme alanı

\- `components/chat/settings-panel.tsx`

&#x20; - profil, tema, dil, kimlik, Nacom Pass alanı

\- `components/chat/nacom-pass-modal.tsx`

&#x20; - Nacom Pass tanıtım ve kod aktivasyon modalı

\- `components/auth/auth-form.tsx`

&#x20; - email/password ve Google login

\- `app/auth/callback/page.tsx`

&#x20; - Supabase OAuth code exchange + `/chat` redirect



\## Mevcut Özellikler



\### Login / Auth

\- Email/password giriş ve kayıt

\- Google ile giriş

\- Auth callback route mevcut

\- Giriş sonrası `/chat` yönlendirmesi var

\- Türkçe default, İngilizce opsiyonel dil yapısı var

\- Auth ekranında tema kontrolü kaldırıldı; tema ayarlardan yönetiliyor



\### Chat sistemi

\- Direct conversation tabanlı özel mesajlaşma

\- Privacy-first yapı:

&#x20; - açık keşif kaldırıldı

&#x20; - exact-match private search (`@username` veya tam UUID)

&#x20; - önce istek gönderme, sonra kabul edilirse sohbet açılması

\- Mevcut konuşmalar, request listesi ve private search akışı çalışıyor

\- Mobilde inbox → thread yaklaşımı uygulanmaya başlandı



\### Realtime yapı

\- Supabase Realtime kullanılıyor

\- İlk broad refresh yaklaşımı daha hedefli bir modele çevrildi

\- Optimistic UI eklendi:

&#x20; - mesaj kullanıcı tarafında anında görünür

&#x20; - `client\_id`, `client\_created\_at`, `delivery\_state` alanları frontend-only olarak kullanılıyor

\- Pending / failed durumları UI’da gösteriliyor

\- Reconciliation mantığı geliştirildi ve duplicate riski azaltıldı



\### UI özellikleri

\- Premium, koyu ağırlıklı modern görünüm

\- Sidebar + main shell + settings panel yapısı

\- Nacom Pass modalı

\- Toast / notice tabanlı bazı kullanıcı geri bildirimleri

\- Mobil inbox/thread davranışı için ilk responsive ayrım yapılmış durumda

\- Google login ve deploy ile canlı demo kullanılabilir durumda



\### Premium / Nacom Pass

\- Üyelik sistemi adı: \*\*Nacom Pass\*\*

\- Tier yapısı:

&#x20; - Plus

&#x20; - Premium

&#x20; - Ultimate

\- Temel kullanıcı tarafı:

&#x20; - üyelik durumu gösterimi

&#x20; - kod aktivasyonu

&#x20; - premium kimlik görünümü

\- Görsel etkiler:

&#x20; - gradient username

&#x20; - blue badge

&#x20; - tier bazlı farklılaştırma

\- Owner/admin sadece belirli email için düşünülmüş:

&#x20; - `harunefesari128@gmail.com`



\## Veritabanı Yapısı



\### Mevcut ana tablolar

\- `profiles`

&#x20; - kullanıcı profilleri

&#x20; - username, display\_name, bio, avatar\_path, language, theme, last\_seen\_at vb.

\- `conversations`

&#x20; - sohbet üst varlığı

\- `conversation\_participants`

&#x20; - kullanıcı-sohbet ilişkisi

&#x20; - `last\_read\_at` mevcut

\- `conversation\_messages`

&#x20; - sohbet mesajları

\- `chat\_requests`

&#x20; - sohbet istekleri

\- `nacom\_pass\_activation\_codes`

&#x20; - üyelik aktivasyon kodları

\- `nacom\_pass\_memberships`

&#x20; - kullanıcı üyelik durumu

\- `nacom\_pass\_preferences`

&#x20; - premium kişiselleştirme tercihleri

\- `nacom\_pass\_events`

&#x20; - audit trail / üyelik olayları



\### İlişkiler

\- `profiles` ↔ `conversation\_participants`

\- `conversations` ↔ `conversation\_participants`

\- `conversations` ↔ `conversation\_messages`

\- `profiles/auth.users` ↔ `nacom\_pass\_memberships`

\- `nacom\_pass\_activation\_codes` ↔ `nacom\_pass\_memberships`

\- `nacom\_pass\_memberships` ↔ `nacom\_pass\_preferences`



\### Storage

\- `avatars` bucket açıldı ve kullanılmaya devam ediyor



\## Çözülen Problemler



\- \*\*Google OAuth callback build sorunu\*\*  

&#x20; `useSearchParams()` App Router production build için Suspense uyumlu hale getirildi.  

\- \*\*Google login deploy sorunu\*\*  

&#x20; Google Cloud + Supabase redirect URL’leri Vercel domainine göre ayarlandı.

\- \*\*Settings scroll bug\*\*  

&#x20; Üst summary/profile bloğunun sticky davranışı kaldırıldı; panel normal scroll yüzeyi haline getirildi.

\- \*\*Mobil stacked desktop görünümü\*\*  

&#x20; Phone tarafında inbox-first akışa geçiş başlatıldı.

\- \*\*Broad realtime refresh yaklaşımı\*\*  

&#x20; Daha hedefli optimistic/realtime senaryosuna geçildi.

\- \*\*Duplicate / reconciliation problemleri\*\*  

&#x20; `client\_id` ve `client\_created\_at` ile optimistic eşleşme iyileştirildi.

\- \*\*Nacom Pass backend\*\*  

&#x20; SQL-first membership, code, preference, events yapısı kuruldu.

\- \*\*Google login + Vercel deploy\*\*  

&#x20; Canlı ortamda çalışacak şekilde oturdu.  

&#x20; :contentReference\[oaicite:4]{index=4} :contentReference\[oaicite:5]{index=5} :contentReference\[oaicite:6]{index=6}



\## Bilinen Problemler / Eksikler



\- \*\*Scroll / auto-scroll davranışı hâlâ sorunlu\*\*

&#x20; - kullanıcı yukarı çıkınca bazen aşağı zorlanıyor

&#x20; - mobil klavye/input açılırken zıplama yaşanabiliyor

&#x20; - hedef çözüm: tüm sayfa değil, yalnızca thread/message-list scroll etsin

\- \*\*Realtime canlı ortamda tam doğrulanmış değil\*\*

&#x20; - phase 3 kodlandı fakat production testleri karışık ilerledi

&#x20; - push/deploy ile her seferinde yeniden test gerekiyor

\- \*\*Seen / read receipts henüz uygulanmadı\*\*

&#x20; - plan hazır

&#x20; - `conversation\_participants.last\_read\_at` üzerinden kurgulanacak

\- \*\*Liquid glass henüz bitmiş değil\*\*

&#x20; - plan var

&#x20; - Premium için subtle, Ultimate için stronger glass hedefleniyor

\- \*\*Mobile/Desktop separation hâlâ tamamlanmadı\*\*

&#x20; - mobil header ve bazı desktop leak’leri temizlenecek

\- \*\*Phone number flow çalışmıyor\*\*

&#x20; - SMS provider yok

&#x20; - şu an dürüst şekilde “aktif değil” mesajı vermesi hedefleniyor

\- \*\*3-dot menu + sohbet silme özelliği henüz eklenmedi\*\*

\- \*\*Sunum / dokümantasyon üretimi dışarıdan ayrıca hazırlanıyor\*\*



\## Geliştirme Notları



\- `lib/supabase.ts` kritik dosyadır; kolay kolay değiştirilmemeli.

\- Proje davranış katmanı ağırlıklı olarak `components/chat/chat-screen.tsx` içindedir.

\- Büyük redesign yerine kontrollü, phase-based değişiklikler daha güvenli.

\- Yeni özellikler eklenirken çalışan akışlar bozulmamalı:

&#x20; - auth

&#x20; - Google login

&#x20; - request-first chat sistemi

&#x20; - avatar upload

&#x20; - Nacom Pass activation

\- Supabase tarafında tablo silinmez; migration ile ilerlenir.

\- `messages` için doğrudan tek tablo odaklı yapı yerine conversation-based model kullanılmaktadır ve korunmalıdır.

\- Türkçe varsayılan dildir; İngilizce opsiyonel kalmalıdır.

\- Desktop deneyim korunmalı; mobil için ayrı davranış tanımlanmalıdır.

\- Auto-scroll agresif olmamalı; manuel kullanıcı scroll pozisyonuna saygı gösterilmelidir.

\- Owner/admin davranışı UI’dan gizli olsa da backend tarafında da doğrulanmalıdır.

\- Vercel deploy GitHub push’a bağlıdır; canlı demo için `git push` unutulmamalıdır.



\## Son Durum



\- Proje çalışır ve deploy edilebilir durumda.

\- Google ile giriş ve Vercel canlı ortam kurulmuş durumda.

\- Nacom Pass backend + temel UI var.

\- Mobil inbox/thread ve settings scroll fix’i işlendi.

\- Realtime optimistic layer geliştirildi, ancak production davranışı tekrar test edilmelidir.

\- Scroll davranışı en kritik açık problem olarak devam ediyor.

\- Bir sonraki mantıklı adımlar:

&#x20; 1. Scroll modelini yalnızca message-list container’a taşımak

&#x20; 2. Realtime’ı canlı ortamda yeniden doğrulamak

&#x20; 3. Seen/read status eklemek

&#x20; 4. Liquid glass görünürlüğünü tamamlamak

&#x20; 5. Mobil/desktop ayrımını temizlemek

## 2026 Controlled Chat Rescue Reset (Core Stabilization)

- Rescue mode flag added in `components/chat/chat-screen.tsx` to stabilize core messaging first.
- Active chat state now resolves from one consistent model:
  - selected profile
  - direct conversation for that profile
  - active conversation id fallback only when it belongs to that same profile
  - temporary active thread binding (profile + conversation id) so newly created chats render/send immediately even before full refresh
  - pending request state for the selected profile
- Sidebar search visibility no longer clears the selected thread.
- Core chat behavior prioritized and verified:
  - open existing conversation
  - reopen archived conversation via direct restore/create path
  - create direct conversation when needed
  - send message using existing optimistic + realtime reconciliation flow

### Temporary Rescue-Mode Disables (Reversible)

- Locked chats UI and modal flows are hidden/disabled.
- Manual favorites interactions are hidden/disabled.
- Shared lock password and downgrade modal flows are disabled.
- Header advanced chat actions (favorite/lock/clear/delete) are disabled.
- Composer request gating is relaxed to reduce dead-end states.
- Rescue mode no longer depends on `conversation_participants.cleared_at` during participant load.
- Rescue mode no longer calls `public.get_locked_chat_password_state()`; locked password fetch path is skipped.
- Rescue mode now has a frontend fallback path to create/bind direct conversations (conversation + both participants) when RPC creation does not return a usable conversation id.

### Safety Scope

- Auth, Google login callback flow, Supabase core setup, and realtime core architecture were not rebuilt.
- No database schema or migration changes were introduced in this rescue pass.

## 2026 Locked Chats + Manual Favorites v2

- `conversation_preferences` eklendi.
- Her kullanıcı için konuşma bazında `is_favorite` ve `is_locked` tutulur.
- Favoriler artık otomatik üretilmez; yalnızca kullanıcı tarafından manuel olarak işaretlenen sohbetler favorilere girer.
- Kilitli sohbetler normal sohbet listesi ve normal favorilerden ayrılır.
- Kilitli sohbetler tek tek sohbet parolasıyla değil, kullanıcıya ait tek bir ortak uygulama parolasıyla korunur.
- Ortak parola `locked_chat_settings.password_hash` içinde hash olarak tutulur; düz metin parola saklanmaz.
- Kilitli sohbet alanı oturum bazlı açılır; parola doğrulandıktan sonra yalnızca mevcut oturum için görünür olur.
- Kilitli sohbetler parola girilmeden hiçbir giriş noktasından doğrudan açılamaz.
- People / directory alanında kilitli kişiler gerçek kimlik detaylarıyla değil, korumalı placeholder olarak görünür.
- `conversation_participants.cleared_at` eklendi.
- `Clear chat` yalnızca mevcut kullanıcının sohbet görünümünü temizler; mesajları global olarak silmez ve diğer katılımcıları etkilemez.
- `Delete chat` sohbeti mevcut kullanıcının sohbet listesinden kaldırır; kişi people / directory alanında görünür kalır.
- Silinen bir direct conversation, people / directory üzerinden yeniden açılırsa mevcut konuşma yeniden etkinleştirilir.
- Kilitli sohbetler yalnızca Premium ve Ultimate üyeliklerde kullanılabilir.
- Üyelik Premium altına düşerse mevcut kilitli sohbetler için 1 günlük grace period uygulanır.
- Grace bitince kullanıcıdan kilit korumasını kaldırma veya kilit ayarlarını tamamen temizleme kararı isteyen bloke bir çözüm modalı gösterilir.
