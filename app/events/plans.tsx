import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Planlarım: the viewer's private host–guest plans from live events.
// Opened from Keşfet › Etkinlikler (live). Each plan is one pair and is listed
// only to its two people, only after the guest joined (server-side). Pending
// plans come first; "Birlikte yaptık" appears once the event has started, and
// a plan moves to Geçmiş etkinlikler when both sides have confirmed.
// The counterpart is a pixel portrait; this screen never shows a photo.
import { useIsFocused } from "@react-navigation/native";
import { router, useLocalSearchParams } from "expo-router";
import {
  ArrowClockwise, CalendarBlank, CaretRight, CheckCircle, Clock, Handshake, X,
} from "phosphor-react-native";
import { useState, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { DISCOVERY_ACTIVITIES } from "@/src/discovery/activities";
import {
  formatPlanTime, planCounterpart, planPortrait, planStatus, useConfirmEventPlan, useEventPlans,
  type EventPlan, type EventPlans, type PlanStatus,
} from "@/src/discovery/eventPlans";
import { DotLoader } from "@/src/pixel/DotLoader";
import { WidgetGiftPanel } from "@/src/together/WidgetGiftPanel";
import { EmptyNote, FrameScreen, IconButton, Paper, PillButton, frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";

const PRIVACY = "Planlar yalnızca sen ve karşındaki kişi arasında görünür. Keşfet’te kimse göremez.";

export default function PlansScreen() {
  useUiLanguage();
  const focused = useIsFocused();
  // Refetches when the screen regains focus (if stale), on app foreground and
  // every minute while open; the query key is bound to the signed-in account.
  const plans = useEventPlans(focused);
  const { event, plan } = useLocalSearchParams<{ event?: string; plan?: string }>();
  // undefined: nothing picked yet, so the `event` param may preselect.
  const [picked, setPicked] = useState<string | null>();
  const [eventFilter, setEventFilter] = useState(event || null);

  const forEvent = eventFilter ? plans.plans.filter((p) => p.eventId === eventFilter) : [];
  const fromParam = picked === undefined && forEvent.length === 1 ? forEvent[0].planId : null;
  const selectedId = picked === undefined ? (plan ?? fromParam) : picked;
  // A plan that disappeared (withdrawn, cancelled, blocked) simply closes.
  const selected = plans.plans.find((p) => p.planId === selectedId);
  // A host with several guests on the same event sees that event's pairs.
  const filtering = !!eventFilter && forEvent.length > 1;
  const pending = filtering ? plans.pending.filter((p) => p.eventId === eventFilter) : plans.pending;
  const past = filtering ? plans.past.filter((p) => p.eventId === eventFilter) : plans.past;

  return (
    <FrameScreen title={uiText("Planlarım")} back
      right={plans.state === "ok" ? (
        plans.fetching
          ? <View style={s.spinner}><DotLoader color="white" size={14} /></View>
          : <IconButton icon={ArrowClockwise} label={uiText("Planları yenile")} onPress={plans.refresh} />
      ) : null}>
      <Body plans={plans}>
        {selected && (
          <PlanDetail key={selected.planId} plan={selected} me={plans.me} onClose={() => setPicked(null)} />
        )}
        {filtering && (
          <Paper>
            <Text style={s.detail}>{uiText("Bu etkinlikteki planların gösteriliyor.")}</Text>
            <Pressable accessibilityRole="button" onPress={() => setEventFilter(null)} style={s.link}>
              <Text style={s.linkLabel}>{uiText("Tüm planları göster")}</Text>
            </Pressable>
          </Paper>
        )}
        <Paper title={uiText("Bekleyenler")}>
          {plans.error && (
            <Text accessibilityRole="alert" style={[s.error, s.spaced]}>{uiText("Liste yenilenemedi. Son bilinen hâli görüyorsun.")}</Text>
          )}
          {pending.length ? (
            <PlanList plans={pending} me={plans.me} selectedId={selected?.planId} onSelect={setPicked} />
          ) : (
            <EmptyNote title={uiText("Bekleyen planın yok")}
              body={uiText("Keşfet’te bir etkinliğe katıldığında ya da biri senin etkinliğine katıldığında plan burada belirir.")} />
          )}
        </Paper>
        <Paper title={uiText("Geçmiş etkinlikler")}>
          {past.length ? (
            <PlanList plans={past} me={plans.me} selectedId={selected?.planId} onSelect={setPicked} />
          ) : (
            <Text style={s.caption}>{uiText("İkiniz de “Birlikte yaptık” dediğinizde etkinlik buraya taşınır.")}</Text>
          )}
        </Paper>
        <Text style={s.privacy}>{uiText(PRIVACY)}</Text>
      </Body>
    </FrameScreen>
  );
}

/** Gates, first load and hard errors; otherwise the lists. */
function Body({ plans, children }: { plans: EventPlans; children: ReactNode }) {
  useUiLanguage();
  if ((plans.state === undefined && !plans.error) || plans.loading) {
    return (
      <Paper>
        <View style={s.loading} accessibilityLiveRegion="polite">
          <DotLoader color={frame.ink} size={16} />
          <Text style={s.caption}>{uiText("Planlar yükleniyor…")}</Text>
        </View>
      </Paper>
    );
  }
  switch (plans.state) {
    case "unsupported":
      return <Paper><Text style={s.detail}>{uiText("Planlar bu sürümde kullanılamıyor.")}</Text></Paper>;
    case "not_signed_in":
    case "not_real_account":
      return (
        <Paper>
          <Text style={[s.detail, s.spaced]}>{uiText("Planlarını görmek için hesabını bağla.")}</Text>
          <PillButton label={uiText("Hesabını bağla")} onPress={() => router.push("/account")} />
        </Paper>
      );
    case "age_restricted":
      return <Paper><Text style={s.detail}>{uiText("Etkinlikler 18 yaş üstü hesaplara açık.")}</Text></Paper>;
    case "restricted":
      return <Paper><Text style={s.detail}>{uiText("Hesabın şu anda etkinliklere katılamıyor.")}</Text></Paper>;
  }
  if (plans.error && !plans.plans.length) {
    return (
      <Paper>
        <Text accessibilityRole="alert" style={[s.error, s.spaced]}>{plans.error}</Text>
        <PillButton label={uiText("Tekrar dene")} icon={ArrowClockwise} loading={plans.fetching} onPress={plans.refresh} />
      </Paper>
    );
  }
  return <>{children}</>;
}

const STATUS_LABEL: Record<PlanStatus, string> = {
  get upcoming() { return uiText("Yaklaşıyor"); },
  get confirm() { return uiText("Onay bekliyor"); },
  get waiting() { return uiText("Onayladın"); },
  get completed() { return uiText("Birlikte yaptınız"); },
};

function PlanList({ plans, me, selectedId, onSelect }: {
  plans: EventPlan[]; me: string | null; selectedId?: string; onSelect: (id: string) => void;
}) {
  useUiLanguage();
  return (
    <View style={s.list}>
      {plans.map((p) => {
        const other = planCounterpart(p, me);
        const status = planStatus(p);
        const when = formatPlanTime(p.completedAt ?? p.startsAt);
        const active = p.planId === selectedId;
        return (
          <Pressable key={p.planId} accessibilityRole="button" accessibilityState={{ selected: active }}
            accessibilityLabel={uiText("{{v1}}, {{v2}} ile, {{v3}}, {{v4}}", [p.title, other.name, when, STATUS_LABEL[status]])}
            onPress={() => { haptic(); onSelect(p.planId); }}>
            {({ pressed }) => (
              <View style={[s.row, active && s.rowActive, pressed && s.pressed]}>
                <Image source={{ uri: planPortrait(other.id) }} style={s.thumb} accessible={false} />
                <View style={s.rowText}>
                  <Text style={s.name} numberOfLines={1}>{p.title}</Text>
                  <Text style={s.caption} numberOfLines={1}>{other.name} · {when}</Text>
                </View>
                <Text style={[s.badge, status === "confirm" && s.badgeAction, status === "completed" && s.badgeDone]}>
                  {STATUS_LABEL[status]}
                </Text>
                <CaretRight size={15} color={frame.faint} />
              </View>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

function PlanDetail({ plan, me, onClose }: { plan: EventPlan; me: string | null; onClose: () => void }) {
  useUiLanguage();
  const confirm = useConfirmEventPlan();
  const other = planCounterpart(plan, me);
  const status = planStatus(plan);
  const activity = DISCOVERY_ACTIVITIES.find((a) => a.id === plan.activity)?.label;
  const busy = confirm.busyId === plan.planId;
  const error = confirm.errorId === plan.planId ? confirm.error : null;
  const portrait = planPortrait(other.id);

  return (
    <Paper style={s.detailPaper}>
      {/* Pixel scene of the counterpart; never a photo. */}
      <Image source={{ uri: portrait }} style={s.cover} resizeMode="cover" accessible={false} />
      <View style={s.detailBody}>
        <Text style={s.caption}>Plan{activity ? ` · ${activity}` : ""}</Text>
        <Text accessibilityRole="header" style={s.title}>{plan.title}</Text>
        <View style={s.meta}>
          <CalendarBlank size={15} color={frame.muted} />
          <Text style={s.caption}>{formatPlanTime(plan.startsAt)}</Text>
        </View>
        <View style={s.person}>
          <Image source={{ uri: portrait }} style={s.personPhoto} accessible={false} />
          <View style={s.rowText}>
            <Text style={s.name}>{other.name}</Text>
            <Text style={s.caption}>{other.role === "host" ? uiText("Ev sahibi") : uiText("Etkinliğine katılan")}</Text>
          </View>
        </View>
        <View style={s.checks} accessible
          accessibilityLabel={uiText("Sen {{v1}}, {{v2}} {{v3}}", [plan.myConfirmed ? uiText("onayladın") : uiText("henüz onaylamadın"), other.name, plan.otherConfirmed ? uiText("onayladı") : uiText("henüz onaylamadı")])}>
          <Confirmation label={uiText("Sen")} done={plan.myConfirmed} />
          <Confirmation label={other.name} done={plan.otherConfirmed} />
        </View>
        <Text accessibilityLiveRegion="polite" style={s.detail}>{statusCopy(status, plan, other.name)}</Text>
        {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
        {status === "confirm" && (
          <PillButton label={uiText("Birlikte yaptık")} icon={Handshake} tone="success" loading={busy}
            onPress={async () => { if (await confirm.confirm(plan.planId)) haptic("success"); }} />
        )}
        {status === "completed" && (
          <View style={s.gift}>
            <WidgetGiftPanel target={{ plan: plan.planId }} peerName={other.name} />
          </View>
        )}
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={uiText("Planı kapat")} style={s.close} onPress={onClose}>
        <X size={19} weight="bold" color={frame.ink} />
      </Pressable>
    </Paper>
  );
}

function statusCopy(status: PlanStatus, plan: EventPlan, name: string) {
  switch (status) {
    case "upcoming": return uiText("Etkinlik başladıktan sonra ikiniz de “Birlikte yaptık” diyebilirsiniz.");
    case "confirm": return plan.otherConfirmed
      ? uiText("{{v1}} “Birlikte yaptık” dedi. Sen de onaylarsan Geçmiş etkinlikler’e taşınır.", [name])
      : uiText("Buluştuysanız onayla. İkiniz de onaylayınca Geçmiş etkinlikler’e taşınır.");
    case "waiting": return uiText("Onayın kayıtlı. {{v1}} onaylayınca plan tamamlanır.", [name]);
    case "completed": return uiText("{{v1}} tarihinde birlikte yaptınız.", [formatPlanTime(plan.completedAt as string)]);
  }
}

function Confirmation({ label, done }: { label: string; done: boolean }) {
  useUiLanguage();
  return (
    <View style={s.check}>
      {done ? <CheckCircle size={17} color={frame.success} weight="fill" /> : <View style={{ width: 17, height: 17, borderRadius: 9, borderWidth: 1.5, borderColor: frame.faint }} />}
      <Text style={s.checkLabel} numberOfLines={1}>{label}</Text>
      {!done && <Clock size={13} color={frame.faint} />}
    </View>
  );
}

const s = StyleSheet.create({
  spinner: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  spaced: { marginBottom: 12 },
  list: { gap: 6 },
  row: {
    minHeight: 58, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8, paddingVertical: 7,
    borderRadius: 16, backgroundColor: frame.paperRaised, borderWidth: 1, borderColor: frame.line,
  },
  rowActive: { borderColor: frame.ink },
  pressed: { opacity: 0.7 },
  thumb: { width: 40, height: 36, borderRadius: 10, backgroundColor: frame.canvasRaised },
  rowText: { flex: 1 },
  name: { color: frame.ink, fontSize: 15, fontWeight: "700" },
  caption: { color: frame.muted, fontSize: 13, lineHeight: 17 },
  detail: { color: frame.ink, fontSize: 14, lineHeight: 19 },
  error: { color: frame.danger, fontSize: 13 },
  badge: {
    fontSize: 11, fontWeight: "800", color: frame.inkSoft, backgroundColor: frame.insetSoft, borderRadius: 8,
    paddingHorizontal: 7, paddingVertical: 3, overflow: "hidden",
  },
  badgeAction: { color: frame.accentInk, backgroundColor: frame.accent },
  badgeDone: { color: frame.success, backgroundColor: frame.successSoft },
  link: { minHeight: 36, justifyContent: "center", alignSelf: "flex-start" },
  linkLabel: { color: frame.ink, fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
  detailPaper: { padding: 0, overflow: "hidden" },
  cover: { width: "100%", height: 120, backgroundColor: frame.canvasRaised },
  detailBody: { padding: 16, gap: 8 },
  title: { color: frame.ink, fontSize: 23, fontWeight: "800", letterSpacing: -0.65 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  person: { flexDirection: "row", alignItems: "center", gap: 10, padding: 9, backgroundColor: frame.paperRaised, borderRadius: 14 },
  personPhoto: { width: 46, height: 42, borderRadius: 11, backgroundColor: frame.canvasRaised },
  checks: { flexDirection: "row", gap: 8 },
  check: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 10,
    borderRadius: 12, backgroundColor: frame.insetSoft,
  },
  checkLabel: { flex: 1, color: frame.ink, fontSize: 13, fontWeight: "600" },
  close: {
    position: "absolute", top: 9, right: 9, width: 44, height: 44, borderRadius: 22, backgroundColor: frame.paper,
    alignItems: "center", justifyContent: "center",
  },
  gift: { marginTop: 6, paddingTop: 14, borderTopWidth: 1, borderTopColor: frame.line },
  privacy: { color: frame.onCanvasMuted, fontSize: 13, lineHeight: 18, marginHorizontal: 20, marginTop: 8 },
});
