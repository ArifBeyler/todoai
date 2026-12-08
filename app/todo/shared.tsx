import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
// Friend task invitation (/todo/shared), the fourth way in from /todo/create.
//
//  - Form: an accepted friend (useFriends), title, date and time (same native
//    picker as /todo/new), optional place, and a duration on a curved tick
//    ruler with a large live minutes number plus tap options.
//  - Send: sendSharedTask (src/together/sharedTasks.ts) with one Expo crypto
//    UUID per submission. The UUID is bound to a digest of the payload and
//    kept across ambiguous failures and restarts (same idea as
//    src/messages/direct.ts), so retrying after a lost response can never
//    create a second invitation. A changed form is a new submission.
//  - Nothing is inserted locally. Rows come from list_shared_tasks only; this
//    screen invalidates ["shared-tasks"] and closes the /todo modal stack, so
//    the user lands back where they pressed +.
import AsyncStorage from "@react-native-async-storage/async-storage";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Crypto from "expo-crypto";
import { router, type Href } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type AccessibilityActionEvent,
} from "react-native";
import Animated, {
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CalendarBlank, Check, Clock, MapPin, UserPlus } from "phosphor-react-native";
import { RpcError } from "@/src/discovery/nearby";
import { renderPortrait } from "@/src/pixel/scene";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useFriends, type RealFriend } from "@/src/social/friends";
import { SHARED_TASKS_KEY, sendSharedTask } from "@/src/together/sharedTasks";
import { useFinishCreation } from "@/src/todos/creation";
import { Caption, EmptyNote, frame, FrameScreen, Paper, PillButton } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";

// ── Limits ────────────────────────────────────────────────────────────────

const TITLE_MAX = 80;
const PLACE_MAX = 80;
const MIN_MINUTES = 5;
const MAX_MINUTES = 240;
const STEP = 5;
const QUICK = [15, 30, 45, 60, 90, 120] as const;
const DEFAULT_MINUTES = 30;
const MAX_DAYS_AHEAD = 365;

const isUuid = (v: unknown): v is string =>
  typeof v === "string" && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(v);

const clampMinutes = (m: number) =>
  Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, Math.round(m / STEP) * STEP));

// ── Errors ────────────────────────────────────────────────────────────────

/** Turkish text for a failed send. Unknown failures are treated as ambiguous. */
function sendError(error: unknown): string {
  if (error instanceof RpcError) {
    if (error.kind === "account_changed") return uiText("Hesap değişti. Daveti bu hesapla yeniden hazırla.");
    if (error.kind === "session_expired") return uiText("Oturumun sona erdi. Yeniden giriş yapıp tekrar dene.");
    const r = error.reason ?? "";
    if (/not_friends|not_friend|peer/i.test(r)) return uiText("Bu kişiyle artık arkadaş değilsiniz. Başka bir arkadaş seç.");
    if (/not_real_account|not_signed_in/i.test(r)) return uiText("Ortak görev için önce hesabını Apple, Google ya da e-postayla bağla.");
    if (/rate_limit/i.test(r)) return uiText("Çok fazla davet gönderildi. Biraz bekleyip yeniden dene.");
    if (/title/i.test(r)) return uiText("Görev adı 1 ile {{v1}} karakter arasında olmalı.", [TITLE_MAX]);
    if (/starts_at|past/i.test(r)) return uiText("Başlangıç zamanı ileri bir tarih olmalı.");
    if (/duration/i.test(r)) return uiText("Süre {{v1}} ile {{v2}} dakika arasında olmalı.", [MIN_MINUTES, MAX_MINUTES]);
    if (/place/i.test(r)) return uiText("Yer en fazla {{v1}} karakter olabilir.", [PLACE_MAX]);
    if (/request_id|conflict|duplicate/i.test(r)) return uiText("Bu davet başka bilgilerle zaten gönderilmiş. Formu değiştirip yeniden dene.");
    if (/not_allowed|forbidden|permission|not_found/i.test(r)) return uiText("Bu arkadaşa şu anda ortak görev gönderilemiyor.");
    if (/invalid|check constraint|violates/i.test(r)) return uiText("Görev bilgileri geçersiz. Kontrol edip yeniden dene.");
  }
  return uiText("Sunucuya ulaşılamadı. Davet gitmiş olabilir; aynı bilgilerle yeniden denemek güvenli, iki kez gönderilmez.");
}

// ── One request id per submission ─────────────────────────────────────────

type Payload = { peerId: string; title: string; startsAt: string; durationMinutes: number; place: string | null };
type Attempt = { id: string; digest: string };

const attemptKey = (owner: string) => "dayframe:shared-task-attempt:" + owner;
const digestOf = (id: string, p: Payload) =>
  Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    // Fixed field order, so the same form always gives the same digest.
    JSON.stringify([id, p.peerId, p.title, p.startsAt, p.durationMinutes, p.place]),
  );

/**
 * Reuses the stored id while the payload is unchanged (ambiguous failure,
 * retry after restart) and mints a new one when the form changed. Only the
 * id and a salted digest are stored, never the title or place.
 */
async function requestIdFor(owner: string, payload: Payload): Promise<string> {
  const key = attemptKey(owner);
  let previous: Attempt | null = null;
  try {
    const saved = await AsyncStorage.getItem(key);
    previous = saved ? (JSON.parse(saved) as Attempt) : null;
  } catch {
    previous = null;
  }
  if (previous && isUuid(previous.id) && (await digestOf(previous.id, payload)) === previous.digest) {
    return previous.id;
  }
  const id = Crypto.randomUUID();
  // Must be stored before the request leaves, or a crash could orphan it.
  await AsyncStorage.setItem(key, JSON.stringify({ id, digest: await digestOf(id, payload) }));
  return id;
}

// ── Date helpers ──────────────────────────────────────────────────────────

function defaultStart() {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15, 0, 0);
  return d;
}

const dateLabel = (d: Date) => d.toLocaleDateString(appLocale(), { weekday: "short", day: "numeric", month: "long" });
const timeLabel = (d: Date) => d.toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit", hour12: false });
const durationLabel = (m: number) => {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return uiText("{{v1}} dakika", [m]);
  return r ? uiText("{{v1}} saat {{v2}} dakika", [h, r]) : uiText("{{v1}} saat", [h]);
};

type PickerMode = "date" | "time";

// ── Screen ────────────────────────────────────────────────────────────────

export default function SharedTaskScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const finish = useFinishCreation();
  const client = useQueryClient();
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const { friends, loading: friendsLoading, failed: friendsFailed, refresh } = useFriends();

  const [peer, setPeer] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [place, setPlace] = useState("");
  const [startsAt, setStartsAt] = useState(defaultStart);
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [picker, setPicker] = useState<PickerMode | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  // The ref is the real lock: a second tap lands before React re-renders.
  const lock = useRef(false);

  // A friend who left the accepted list cannot stay selected.
  useEffect(() => {
    if (peer && !friendsLoading && !friends.some((f) => f.id === peer)) setPeer(null);
  }, [friends, friendsLoading, peer]);

  const trimmedTitle = title.trim();
  const trimmedPlace = place.trim();
  // Recomputed every render (cheap), so a time that passes while the form is
  // open is caught on the next interaction.
  const problems = (() => {
    const list: string[] = [];
    const now = Date.now();
    if (!peer) list.push(uiText("Bir arkadaş seç."));
    if (!trimmedTitle) list.push(uiText("Görevin adını yaz."));
    else if (trimmedTitle.length > TITLE_MAX) list.push(uiText("Görev adı en fazla {{v1}} karakter olabilir.", [TITLE_MAX]));
    if (trimmedPlace.length > PLACE_MAX) list.push(uiText("Yer en fazla {{v1}} karakter olabilir.", [PLACE_MAX]));
    if (startsAt.getTime() <= now) list.push(uiText("Bu saat geçti. İleri bir zaman seç."));
    else if (startsAt.getTime() > now + MAX_DAYS_AHEAD * 86_400_000) list.push(uiText("En fazla bir yıl sonrası için davet gönderebilirsin."));
    if (!Number.isInteger(minutes) || minutes !== clampMinutes(minutes)) {
      list.push(uiText("Süre {{v1}} ile {{v2}} dakika arasında olmalı.", [MIN_MINUTES, MAX_MINUTES]));
    }
    return list;
  })();

  const edited = useCallback(() => setError(null), []);
  const pickPeer = useCallback((id: string) => { setPeer(id); edited(); }, [edited]);
  const pickMinutes = useCallback((m: number) => { setMinutes(m); edited(); }, [edited]);

  const submit = async () => {
    setTouched(true);
    if (lock.current || problems.length || !owner || !peer) return;
    lock.current = true;
    setSubmitting(true);
    setError(null);
    const payload: Payload = {
      peerId: peer,
      title: trimmedTitle,
      startsAt: startsAt.toISOString(),
      durationMinutes: minutes,
      place: trimmedPlace || null,
    };
    try {
      const requestId = await requestIdFor(owner, payload);
      const id = await sendSharedTask(owner, { requestId, ...payload });
      if (!isUuid(id)) throw new RpcError("offline", "invalid_id");
      await AsyncStorage.removeItem(attemptKey(owner)).catch(() => undefined);
      haptic("success");
      await client.invalidateQueries({ queryKey: [SHARED_TASKS_KEY] }).catch(() => undefined);
      // Keeps the lock: the screen is leaving and must not send twice.
      finish();
    } catch (e) {
      // It may have committed before the failure; let lists show server truth.
      void client.invalidateQueries({ queryKey: [SHARED_TASKS_KEY] });
      setError(sendError(e));
      lock.current = false;
      setSubmitting(false);
    }
  };

  const onPickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    const mode = picker;
    if (Platform.OS === "android") setPicker(null);
    if (!selected || !mode || (Platform.OS === "android" && event.type !== "set")) return;
    edited();
    setStartsAt((prev) => {
      const next = new Date(prev);
      if (mode === "date") next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      else next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      return next;
    });
  };

  const ready = real && !!owner;
  const shownProblem = touched ? problems[0] : null;
  const message = error ?? shownProblem;

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <FrameScreen title={uiText("Arkadaşla planla")} back bottomPadding={24}>
        {!ready ? (
          <Paper>
            <EmptyNote
              title={uiText("Önce hesabını bağla")}
              body={uiText("Ortak görevler yalnızca bağlı hesaplar ve kabul edilmiş arkadaşlar arasında gönderilir.")}
              action={<PillButton label={uiText("Hesabı bağla")} onPress={() => router.push("/account" as Href)} />}
            />
          </Paper>
        ) : (
          <>
            <Paper title={uiText("Kiminle?")}>
              <FriendPicker
                friends={friends}
                loading={friendsLoading}
                failed={friendsFailed}
                selected={peer}
                disabled={submitting}
                onSelect={pickPeer}
                onRetry={() => void refresh()}
              />
            </Paper>

            <Paper title={uiText("Ne yapacaksınız?")}>
              <TextInput
                value={title}
                onChangeText={(v) => { setTitle(v); edited(); }}
                editable={!submitting}
                placeholder={uiText("Örn. Moda sahilinde yürüyüş")}
                placeholderTextColor={frame.faint}
                maxLength={TITLE_MAX}
                style={styles.input}
                accessibilityLabel={uiText("Görev adı")}
                returnKeyType="done"
              />
              <Text style={[styles.counter, trimmedTitle.length > TITLE_MAX && styles.counterOver]}>
                {trimmedTitle.length}/{TITLE_MAX}
              </Text>

              <Caption style={styles.spaced}>{uiText("Tarih ve saat")}</Caption>
              <View style={styles.dateRow}>
                <Field
                  icon={<CalendarBlank size={16} color={frame.inkSoft} />}
                  label={uiText("Tarih")}
                  value={dateLabel(startsAt)}
                  onPress={() => setPicker("date")}
                  disabled={submitting}
                  grow
                />
                <Field
                  icon={<Clock size={16} color={frame.inkSoft} />}
                  label={uiText("Saat")}
                  value={timeLabel(startsAt)}
                  onPress={() => setPicker("time")}
                  disabled={submitting}
                />
              </View>

              <Caption style={styles.spaced}>{uiText("Yer (isteğe bağlı)")}</Caption>
              <View style={styles.placeWrap}>
                <MapPin size={16} color={frame.inkSoft} />
                <TextInput
                  value={place}
                  onChangeText={(v) => { setPlace(v); edited(); }}
                  editable={!submitting}
                  placeholder={uiText("Örn. Moda Parkı")}
                  placeholderTextColor={frame.faint}
                  maxLength={PLACE_MAX + 20}
                  style={styles.placeInput}
                  accessibilityLabel={uiText("Yer, isteğe bağlı")}
                  returnKeyType="done"
                />
              </View>
            </Paper>

            <Paper title={uiText("Ne kadar sürecek?")}>
              <DurationRuler value={minutes} onChange={pickMinutes} disabled={submitting} />
            </Paper>
          </>
        )}
      </FrameScreen>

      {ready ? (
        // Pinned above the home indicator on every phone size; rides the keyboard.
        <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
          {message ? (
            <Text style={styles.error} accessibilityRole="alert" accessibilityLiveRegion="assertive">
              {message}
            </Text>
          ) : null}
          <PillButton
            label={submitting ? uiText("Gönderiliyor") : uiText("Daveti gönder")}
            icon={UserPlus}
            tone="light"
            onPress={() => void submit()}
            disabled={submitting || (touched && problems.length > 0)}
            loading={submitting}
            style={styles.cta}
          />
        </View>
      ) : null}

      {Platform.OS === "android" && picker ? (
        <DateTimePicker
          locale={appLocale()}
          value={startsAt}
          mode={picker}
          display="default"
          is24Hour
          minimumDate={picker === "date" ? new Date() : undefined}
          onChange={onPickerChange}
        />
      ) : null}

      <Modal
        visible={Platform.OS === "ios" && picker !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setPicker(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setPicker(null)}
            accessibilityRole="button"
            accessibilityLabel={uiText("Kapat")}
          />
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle} accessibilityRole="header">
                {picker === "date" ? uiText("Tarih seç") : uiText("Saat seç")}
              </Text>
              <Pressable onPress={() => setPicker(null)} accessibilityRole="button" accessibilityLabel={uiText("Tamam")} hitSlop={8}>
                <View style={styles.modalAction}>
                  <Text style={styles.modalActionText}>{uiText("Tamam")}</Text>
                </View>
              </Pressable>
            </View>
            <View style={styles.pickerWell}>
              {picker ? (
                <DateTimePicker
                  locale={appLocale()}
                  value={startsAt}
                  mode={picker}
                  display="spinner"
                  is24Hour
                  minimumDate={picker === "date" ? new Date() : undefined}
                  onChange={onPickerChange}
                  themeVariant="light"
                  textColor={frame.ink}
                  style={styles.iosPicker}
                />
              ) : null}
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

// ── Pieces ────────────────────────────────────────────────────────────────

function Field({
  icon,
  label,
  value,
  onPress,
  disabled,
  grow,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  onPress: () => void;
  disabled?: boolean;
  grow?: boolean;
}) {
  useUiLanguage();
  return (
    <Pressable
      style={grow ? styles.flex : styles.timeField}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={uiText("{{v1}} seç, {{v2}}", [label, value])}
      accessibilityState={{ disabled: !!disabled }}
    >
      <View style={[styles.field, disabled && styles.dim]}>
        <View style={styles.fieldIcon}>{icon}</View>
        <View style={styles.flex}>
          <Text style={styles.fieldLabel}>{label}</Text>
          <Text style={styles.fieldValue} numberOfLines={1}>
            {value}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function FriendPicker({
  friends,
  loading,
  failed,
  selected,
  disabled,
  onSelect,
  onRetry,
}: {
  friends: RealFriend[];
  loading: boolean;
  failed: boolean;
  selected: string | null;
  disabled: boolean;
  onSelect: (id: string) => void;
  onRetry: () => void;
}) {
  useUiLanguage();
  const portraits = useMemo(() => new Map(friends.map((f) => [f.id, renderPortrait(f.avatar)])), [friends]);
  if (loading) return <Text style={styles.muted}>{uiText("Arkadaşların yükleniyor…")}</Text>;
  if (failed && !friends.length) {
    return (
      <EmptyNote
        title={uiText("Arkadaşlar yüklenemedi")}
        body={uiText("Bağlantını kontrol edip yeniden dene.")}
        action={<PillButton label={uiText("Yeniden dene")} tone="light" onPress={onRetry} />}
      />
    );
  }
  if (!friends.length) {
    return (
      <EmptyNote
        title={uiText("Henüz arkadaşın yok")}
        body={uiText("Ortak görev göndermek için önce bir arkadaşını davet et.")}
        action={<PillButton label={uiText("Arkadaş davet et")} onPress={() => router.push("/invite" as Href)} />}
      />
    );
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.friends}
      accessibilityRole="radiogroup"
      accessibilityLabel={uiText("Arkadaş seç")}
    >
      {friends.map((f) => {
        const on = f.id === selected;
        return (
          <Pressable
            key={f.id}
            onPress={() => {
              haptic("select");
              onSelect(f.id);
            }}
            disabled={disabled}
            accessibilityRole="radio"
            accessibilityLabel={f.name}
            accessibilityState={{ checked: on, disabled }}
          >
            <View style={[styles.friend, disabled && styles.dim]}>
              <View style={[styles.portraitRing, on && styles.portraitRingOn]}>
                <Image source={{ uri: portraits.get(f.id) }} style={styles.portrait} />
                {on ? (
                  <View style={styles.portraitCheck}>
                    <Check size={12} color={frame.accentInk} weight="bold" />
                  </View>
                ) : null}
              </View>
              <Text style={[styles.friendName, on && styles.friendNameOn]} numberOfLines={1}>
                {f.name}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

// ── Duration ruler ────────────────────────────────────────────────────────
// A horizontal tick ruler that bends away from the centre like a dial seen
// edge-on. It snaps to 5-minute steps and the big number follows live. The
// curve is geometry, not animation; Reduce Motion drops the number pop and
// the animated jump when a tap option is chosen.

const GAP = 14;
const RULER_H = 92;
const TICKS = Array.from({ length: (MAX_MINUTES - MIN_MINUTES) / STEP + 1 }, (_, i) => MIN_MINUTES + i * STEP);
const indexOf = (m: number) => (clampMinutes(m) - MIN_MINUTES) / STEP;

function DurationRuler({ value, onChange, disabled }: { value: number; onChange: (m: number) => void; disabled: boolean }) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const ref = useAnimatedRef<Animated.ScrollView>();
  const x = useSharedValue(indexOf(value) * GAP);
  const pop = useSharedValue(1);
  const [width, setWidth] = useState(0);
  // Last value the ruler itself reported, so external changes can be told apart.
  const fromScroll = useRef(value);

  const report = useCallback(
    (i: number) => {
      const m = TICKS[Math.max(0, Math.min(TICKS.length - 1, i))];
      if (m === fromScroll.current) return;
      fromScroll.current = m;
      haptic("select");
      onChange(m);
    },
    [onChange],
  );

  // Only a finger (and the momentum it started) changes the value. Layout and
  // programmatic scrolls never report, so they cannot fight the tap options.
  const user = useSharedValue(false);
  useAnimatedReaction(
    () => Math.round(x.value / GAP),
    (now, prev) => {
      if (user.value && prev !== null && now !== prev) scheduleOnRN(report, now);
    },
  );

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      user.value = true;
    },
    onScroll: (e) => {
      x.value = e.contentOffset.x;
    },
    onMomentumEnd: () => {
      user.value = false;
    },
  });

  // Place the ruler once it has a width (contentOffset is not reliable everywhere).
  useEffect(() => {
    if (width) ref.current?.scrollTo({ x: indexOf(fromScroll.current) * GAP, animated: false });
  }, [width, ref]);

  useEffect(() => {
    if (!reduced) pop.value = withSequence(withTiming(1.06, { duration: 60 }), withTiming(1, { duration: 100 }));
    if (value === fromScroll.current) return;
    // Tap option or accessibility action: move the ruler to match.
    fromScroll.current = value;
    user.value = false;
    if (width) ref.current?.scrollTo({ x: indexOf(value) * GAP, animated: !reduced });
  }, [value, width, reduced, ref, pop, user]);

  const onA11y = (e: AccessibilityActionEvent) => {
    if (disabled) return;
    const dir = e.nativeEvent.actionName === "increment" ? 1 : e.nativeEvent.actionName === "decrement" ? -1 : 0;
    const next = clampMinutes(value + dir * STEP);
    if (dir && next !== value) onChange(next);
  };

  const numberStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const side = Math.max(0, width / 2 - GAP / 2);

  return (
    <View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={uiText("Süre")}
        accessibilityHint={uiText("Artırmak ya da azaltmak için yukarı veya aşağı kaydır.")}
        accessibilityValue={{ text: durationLabel(value) }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={onA11y}
      >
        <Animated.View style={[styles.bigRow, numberStyle]}>
          <Text style={styles.bigNumber} maxFontSizeMultiplier={1.2}>
            {value}
          </Text>
          <Text style={styles.bigUnit} maxFontSizeMultiplier={1.4}>{uiText("dk")}</Text>
        </Animated.View>
        <Text style={styles.bigHint}>{value >= 60 ? durationLabel(value) : uiText("Cetveli kaydır ya da aşağıdan seç")}</Text>

        <View
          style={[styles.ruler, disabled && styles.dim]}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {width ? (
            <Animated.ScrollView
              ref={ref}
              horizontal
              scrollEnabled={!disabled}
              showsHorizontalScrollIndicator={false}
              snapToInterval={GAP}
              decelerationRate="fast"
              scrollEventThrottle={16}
              onScroll={onScroll}
              contentOffset={{ x: indexOf(value) * GAP, y: 0 }}
              contentContainerStyle={{ paddingHorizontal: side }}
            >
              {TICKS.map((m, i) => (
                <Tick key={m} minutes={m} index={i} x={x} />
              ))}
            </Animated.ScrollView>
          ) : null}
          <View pointerEvents="none" style={styles.needle} />
        </View>
      </View>

      <View style={styles.quick}>
        {QUICK.map((m) => {
          const on = m === value;
          return (
            <Pressable
              key={m}
              disabled={disabled}
              onPress={() => {
                haptic("select");
                onChange(m);
              }}
              accessibilityRole="button"
              accessibilityLabel={durationLabel(m)}
              accessibilityState={{ selected: on, disabled }}
            >
              <View style={[styles.quickChip, on && styles.quickChipOn, disabled && styles.dim]}>
                <Text style={[styles.quickText, on && styles.quickTextOn]}>{m}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const Tick = memo(function Tick({ minutes, index, x }: { minutes: number; index: number; x: SharedValue<number> }) {
  const major = minutes % 30 === 0;
  const mid = !major && minutes % 15 === 0;
  const style = useAnimatedStyle(() => {
    const d = (index * GAP - x.value) / GAP;
    const a = Math.min(Math.abs(d), 14);
    return {
      opacity: Math.max(0.18, 1 - a / 12),
      transform: [
        { translateY: Math.min(a * a * 0.22, 34) },
        { rotate: `${Math.max(-40, Math.min(40, d * 3))}deg` },
      ],
    };
  });
  return (
    <Animated.View style={[styles.tickSlot, style]}>
      <View style={[styles.tick, mid && styles.tickMid, major && styles.tickMajor]} />
      {major ? <Text style={styles.tickLabel} maxFontSizeMultiplier={1.2}>{minutes}</Text> : null}
    </Animated.View>
  );
});

// ── Styles ────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dim: { opacity: 0.5 },
  spaced: { marginTop: 16 },
  muted: { fontSize: 14, lineHeight: 20, color: frame.muted },

  input: {
    minHeight: 52,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 16,
    fontSize: 17,
    color: frame.ink,
  },
  counter: { alignSelf: "flex-end", marginTop: 4, fontSize: 12, color: frame.faint, fontVariant: ["tabular-nums"] },
  counterOver: { color: frame.danger, fontWeight: "700" },

  dateRow: { flexDirection: "row", gap: 8 },
  timeField: { minWidth: 118 },
  field: {
    minHeight: 56,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  fieldIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldLabel: { fontSize: 12, color: frame.muted },
  fieldValue: { fontSize: 15, fontWeight: "600", color: frame.ink },

  placeWrap: {
    minHeight: 52,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  placeInput: { flex: 1, minHeight: 50, fontSize: 16, color: frame.ink },

  friends: { gap: 10, paddingRight: 6 },
  friend: { width: 72, alignItems: "center", gap: 6 },
  portraitRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: "transparent", padding: 2 },
  portraitRingOn: { borderColor: frame.ink },
  portrait: { width: "100%", height: "100%", borderRadius: 28, backgroundColor: frame.inset },
  portraitCheck: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: frame.accent,
    borderWidth: 2,
    borderColor: frame.paper,
    alignItems: "center",
    justifyContent: "center",
  },
  friendName: { fontSize: 13, color: frame.inkSoft, maxWidth: 72 },
  friendNameOn: { color: frame.ink, fontWeight: "700" },

  bigRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "center", gap: 6 },
  bigNumber: {
    fontSize: 76,
    lineHeight: 84,
    fontWeight: "700",
    letterSpacing: -3,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  bigUnit: { fontSize: 22, fontWeight: "600", color: frame.muted },
  bigHint: { textAlign: "center", fontSize: 13, color: frame.muted, marginTop: -2 },
  ruler: { height: RULER_H, marginTop: 6, overflow: "hidden" },
  tickSlot: { width: GAP, height: RULER_H, alignItems: "center", paddingTop: 10 },
  tick: { width: 2, height: 14, borderRadius: 1, backgroundColor: frame.faint },
  tickMid: { height: 22, backgroundColor: frame.inkSoft },
  tickMajor: { height: 30, width: 3, backgroundColor: frame.ink },
  tickLabel: {
    position: "absolute",
    top: 46,
    width: 40,
    textAlign: "center",
    fontSize: 12,
    fontWeight: "600",
    color: frame.inkSoft,
    fontVariant: ["tabular-nums"],
  },
  needle: {
    position: "absolute",
    top: 2,
    left: "50%",
    marginLeft: -2,
    width: 4,
    height: 44,
    borderRadius: 2,
    backgroundColor: frame.accentDeep,
  },
  quick: { flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "center", marginTop: 4 },
  quickChip: {
    minWidth: 52,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipOn: { backgroundColor: "#191A1C" },
  quickText: { fontSize: 15, fontWeight: "700", color: frame.ink, fontVariant: ["tabular-nums"] },
  quickTextOn: { color: "#FFFFFF" },

  bottomBar: {
    backgroundColor: frame.canvas,
    paddingHorizontal: 12,
    paddingTop: 10,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: frame.lineOnCanvas,
  },
  error: { color: "#FFB4A6", fontSize: 14, lineHeight: 19, paddingHorizontal: 6 },
  cta: { minHeight: 54 },

  modalRoot: { flex: 1, justifyContent: "flex-end" },
  modalBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(13, 15, 19, 0.55)" },
  modalCard: {
    marginHorizontal: 6,
    marginBottom: 6,
    borderRadius: frame.radiusPaper,
    backgroundColor: frame.paper,
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  modalHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 10 },
  modalTitle: { flex: 1, fontSize: 17, fontWeight: "600", letterSpacing: -0.3, color: frame.ink, paddingLeft: 6 },
  modalAction: {
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: 16,
    borderRadius: frame.radiusPill,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
  modalActionText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  pickerWell: {
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    overflow: "hidden",
  },
  iosPicker: { width: "100%", alignSelf: "center" },
});
