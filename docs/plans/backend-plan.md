# Dayko real-people backend plan (draft, 2 Dec 2026)

Planner: Fable 5.2 subagent (read-only). Status: draft, awaiting independent review and the owner's decisions. Nothing here is deployed.

## 0. Findings that shape the plan
- `supabase/migrations/20260317_init.sql`: `public.users` is not tied to `auth.users`; it has `photo_url` and a `user_photos` table, which contradicts "never store the photo".
- `dispatch-notifications` is a stub (marks events sent, sends nothing).
- Supabase is only used in `src/pixel/convert.ts`, `src/todos/parseTodo.ts`, `src/services/falService.ts`, each calling `signInAnonymously()` on its own.
- `expo-apple-authentication` is installed but never called; `app/auth.tsx` only redirects.
- `expo-location` is not installed. `expo-notifications` is not in app.json plugins; `extra.eas.projectId` is a placeholder (needed for Expo push tokens).
- Widget reads keychain item `latestFrame` (group `73ANVUDATZ.com.arifbeyler.dayframe.frame`), written by JS only while the app is open; 30-min timeline.
- `profileModel.ts` enforces 13+; `useSettingsStore` already has `discoverable` and `requestsFrom`.

## 1. Backend
Existing work:
- Drop both migrations (never deployed); write one baseline `supabase/migrations/20261203_social_baseline.sql`.
- Keep `stylize-photo`, `parse-todo`, `_shared/*`. Add a per-user daily cap to `stylize-photo` (anonymous + paid fal = cost hole).
- Park (don't deploy) `generate-visual`, `poll-generation`, `process-generation-jobs`, `schedule-generation`, `fal-webhook` and their job/cost tables.
- Rewrite `dispatch-notifications` as `send-push` (Expo Push API).

Tables (RLS on everywhere; `me` = `auth.uid()`):
- `profiles(id pk → auth.users, handle citext unique, display_name, avatar jsonb, bio, interests text[], city, partner_id uuid unique null, created_at)`. Select: authenticated, not blocked either way. Update own row; `partner_id` not client-writable.
- `profile_private(user_id pk, birth_year, discoverable bool, requests_from text, notify_requests, notify_messages, is_adult generated)`. Owner only.
- `friendships(id, requester_id, addressee_id, status pending|accepted|declined, created_at, responded_at, unique(least,greatest))`. Select: either party. Writes only via RPCs `send_friend_request`, `respond_friend_request`, `unfriend`. Helper `are_friends(a,b)`.
- `invites(code pk, inviter_id, kind friend|partner, expires_at, used_by, used_at)`. RPCs `create_invite(kind)`, `redeem_invite(code)` (creates accepted friendship; partner sets both `partner_id` in one transaction, fails if either already has one). `end_partnership()`.
- `blocks(blocker_id, blocked_id)`, `reports(id, reporter_id, target_user, target_frame, reason, created_at)` (reports readable by service role only).
- `shared_todos(id, owner_id, title, scene, due_at, created_at)` + `shared_todo_members(todo_id, user_id, status invited|accepted|done|declined, completed_at)`. RPCs `share_todo(title, scene, friend_id)`, `complete_shared_todo(id)`. Personal todos stay local.
- `frames(id, owner_id, image_path, caption, scene, visibility private|friends|partner|public, shared_todo_id null, cell6 null, created_at)`. Select: owner; public & not blocked; friends & `are_friends`; partner & `partner_id = me`.
- `frame_drops(id, frame_id, from_id, to_id, created_at, seen_at)`. RPC `drop_frame(frame_id, to)`; partner drops auto-deliver, friend drops go to an inbox.
- `conversations(id, user_low, user_high, unique)` + `messages(id, conversation_id, sender_id, body, attachment_path, attachment_kind pixel|real, created_at, read_at)`. Insert: sender is me, member, friends, not blocked; `real` only when the other member is my partner (trigger). RPC `mark_read(conversation_id)`.
- `push_tokens(user_id, expo_token unique, updated_at)` owner only.

Storage (private buckets, signed URLs):
- `frames/{owner_id}/{frame_id}.png` — read policy mirrors `frames` select.
- `partner-photos/{conversation_id}/{message_id}.jpg` — active partner pair only; 60 s signed URLs; pg_cron deletes after 30 days and on `end_partnership()`.

Realtime: `postgres_changes` on messages, shared_todo_members, frame_drops, friendships. Typing = broadcast on private `dm:{conversation_id}` (RLS on `realtime.messages`). Seen = `messages.read_at`.

Push and widget: triggers → `send-push` via `pg_net`, honoring `notify_*`. Widget: foreground subscription writes keychain as today; background = Notification Service Extension target (`targets/dayframe-notify`) that downloads the pixel PNG from a short-lived signed URL, writes `latestFrame`, reloads timeline. Widget only ever gets pixel frames.

Auth: anonymous entry via one `ensureSession()`; trigger on `auth.users` creates `profiles` + `profile_private`. Upgrade with Sign in with Apple linked to the anonymous user (verify supabase-js `linkIdentity` with native Apple ID token, else a `merge-account` function). Delete-account RPC (App Store requirement).

## 2. Location on the map
- Opt-in, off by default (server default `discoverable=false`), own consent screen before the iOS prompt.
- Exact coordinates never leave the phone: client sends only a geohash-6 cell (~1.2 × 0.6 km) via `set_location_cell(cell6)`.
- `user_locations(user_id pk, cell6, cell5 generated, pin_lat, pin_lng, updated_at)`, no client select. Pin = stable pseudo-random point in the cell from `hash(user_id, cell6)`.
- `expo-location`, when-in-use, `Accuracy.Low`, on opening Discover; send only on cell change, at most every 6 h; no background location; rows older than 14 days hidden.
- "Hide me" deletes the row and clears `cell6` on public frames; manual neighbourhood pick if permission declined.
- Safety: map and stranger requests 18+ (`is_adult`); 13–17 invite-only. No metres, no "last seen", area label only. Blocks hide both ways.
- Risk: few users per cell still reveals "around Moda"; coarsen to geohash-5 if needed.

## 3. Discover algorithm
v1 RPC `discover_feed(p_cell6, p_cursor, p_limit default 20)` (security definer) → `frame_id, image_path, caption, owner_id, display_name, avatar, area_label, pin_lat, pin_lng, mutual_count, request_state, can_request`.
- Candidates: latest public frame per discoverable adult, last 7 days; exclude me, blocked, reported by me, existing friends.
- Score: `3·band + 2·freshness + 1.5·min(mutuals,3) + 1·interest_overlap`; band same cell6=3, neighbours=2, same cell5=1; freshness `exp(-age_h/24)`; interest = Jaccard on interests + same scene.
- `requests_from` drives `can_request`, not visibility.
- Keyset pagination; map gets top 50 in viewport cell5 set.
- Cold start: widen cell6 → cell5 → city → recent anywhere; keep the 3 Kadıköy samples labelled "örnek" until ≥5 real people. Real growth engine early on = invite links.
- Anti-abuse: 20 requests/day, 5 pending to non-mutuals, 30-day cooldown after decline; 3 distinct reports auto-hide; messages 30/min.
- v2: PostGIS/H3 with k-anonymity, precomputed candidates, learned weights, image moderation.

## 4. Client migration
Every fake goes behind a data-source seam; if Supabase env vars are absent, pilot fakes keep running.
- `src/services/supabase.ts`: `ensureSession()`, typed client, `backendEnabled`.
- `src/state/useSessionStore.ts`, `useSettingsStore.ts`: sync to `profiles` / `profile_private`.
- `src/together/pilot.ts`: `PILOT_FRIENDS` → `useFriends()`.
- `src/together/useTogetherStore.ts`, `TogetherPilot.tsx`: Realtime-driven; timers only when backend off.
- `src/pixel/scene.ts`: two-avatar joint render on device.
- `src/pixel/WidgetSync.ios.tsx`: drop image from signed URL.
- `src/messages/*`, `app/messages/[id].tsx`: cache over `messages`, real seen/typing, partner photo upload.
- `src/discovery/*`: `useDiscoverFrames()` via `discover_feed`; requests via RPC.
- notifications: token registration, server-driven events.
- `app/(onboarding)/name.tsx`, `app/settings.tsx`: profile creation, Apple upgrade, invite entry, delete account.

## 5. Slices (verified on iPhone 14 Pro = A and iPhone 16 Pro = B)
1. Project + identity: baseline with profiles, `ensureSession()`, profile sync. Verify two rows in `profiles`.
2. A real second person: invites, friendships, `dayframe://invite/CODE`, `useFriends()`. Verify A and B see each other; "Ceren" gone when backend on.
3. Partner + shared todo with Realtime. Verify task lands on B, both tick, joint frame on both within ~2 s.
4. Frames + drops (foreground). Verify widget shows B's frame after opening; a third account gets no signed URL.
5. Real messages: read_at, typing broadcast.
6. Partner real photo; ending partnership kills the URL; non-partner chat pixel-only.
7. Push + background widget (EAS projectId, APNs key, `send-push`, NSE). New native build.
8. Apple sign-in, delete account, block/report.
9. Location + real Discover (`expo-location`, new build).

## 6. Open decisions for the owner
1. Supabase project: $10/month in current org, or free project in a separate free org (pauses after a week idle). Planner recommends free org for slices 1–6, paid before outside testers.
2. Location precision: geohash-6 (~1 km, recommended) or geohash-5 (~5 km).
3. Minimum age for map/stranger requests: 18+ recommended, 13–17 invite-only.
4. Partner photo retention: 30-day auto-delete + delete on unpair (recommended).
5. Joint frame: on-device (recommended) or fal (paid).
6. When to require Apple sign-in: optional until a partner link is created (recommended).
7. Sample profiles: keep labelled "örnek" until 5 real people nearby.

## Risks
- NSE writing the shared keychain + reloading the widget is the least proven piece.
- Signed frame URL in push payload passes through Expo's servers (pixel-only, short TTL).
- Anonymous accounts make limits/blocks easy to evade; require Apple sign-in before Discover.
- App Store needs block/report + account deletion before public UGC.
- Self-declared age is not verification.

---

## Review (independent Fable 5.2 reviewer) and accepted changes

Spot-checked by the coder: `useSettingsStore.ts:21` defaults `discoverable: true`; `falService.ts` (used by `useTodoStore`, `useImageGeneration`) calls `generate-visual`/`poll-generation`, so those can't simply be parked.

Must change before slices 1–2:
1. `profiles` select limited to self, friends and pending-request counterparts; everything else via RPCs. Pairing moves to a `partnerships` table; `partner_id` protected by column grants/trigger.
2. `invites`: no client select, 10+ char random codes, throttled `redeem_invite`, partner links need inviter confirmation; storage policies check the partnership on upload and read.
3. RPC hygiene: revoke PUBLIC execute, grant to `authenticated`, pin `search_path` on security-definer functions; social actions require `is_anonymous = false`.
4. Sign in with Apple linking moves into slice 2 (`linkIdentity` with ID token exists in auth-js 2.99.2; enable manual linking; fall back to `signInWithIdToken` if the identity exists).

Must change before location (slice 9):
5. `discover_feed` reads the caller's cell server-side (no client cell parameter), returns only an area label + pin jittered at cell5, rate-limited; one user-confirmed "home area" instead of auto-updates; no `cell6` on `frames`.
6. Age: `is_adult` via a stable function (not a generated column), `birth_year` write-once via RPC; server default `discoverable=false` and don't sync the local `true` default; minors can't post public frames; `requests_from` enforced in `send_friend_request`.

Other fixes:
7. Partner-photo deletion through the Storage API from an Edge Function (SQL delete doesn't remove files; signed URLs can't be revoked). Recipient's device keeps its copy; say so.
8. Slice 6 needs a native build: the photo permission strings ("Fotoğrafın kendisi paylaşılmaz") must change before real partner photos upload. Pixel attachments need their own bucket. Block/report before any non-owner tester gets messaging.
9. Push: `send-push` must fail closed without its secret (current `dispatch-notifications` fails open); URL/secret in Vault; NSE only runs for visible `mutableContent` alerts; signed URL TTL matches the drop TTL; NSE writes keychain service `DayFrameWidget:no-auth`, account `latestFrame`, JSON `{title, png}` with the `.frame` group.
10. Realtime: select policies + publication for subscribed tables; private broadcast needs `realtime.messages` policies, `private: true`, `setAuth`; unfriend is a status change (DELETE events aren't RLS-filtered).
11. App Store: deleting an Apple-linked account must revoke the Apple token; location purpose string; a real review path for reports.

Trim for a 2-phone pilot: defer Discover scoring, anti-abuse numbers, friend-drop inbox, pg_cron cleanup, the Notification Service Extension and all of slice 9 until there are more testers.
