import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useProfileAge } from "@/src/profile/useProfileAge";
import { IntroControls } from "@/src/social/IntroControls";
// Arkadaşlar: real friends (backend), invite a friend, enter a code.
// Creating or redeeming an invite needs a connected account (Apple, Google or
// verified email); the connect card appears inline and the screen carries on.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Alert, Image, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { ArrowClockwise, ShareNetwork, UserPlus } from "phosphor-react-native";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { AccountConnect } from "@/src/social/AccountConnect";
import { ProfileCompletion } from "@/src/profile/ProfileCompletion";
import {
  createInvite,
  groupCode,
  INVITE_ERROR_TEXT,
  inviteLink,
  normalizeCode,
  unfriend,
  useFriends,
  type RealFriend,
} from "@/src/social/friends";
import { usePendingInvite } from "@/src/social/SocialSync";
import { Caption, FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";
import { APP_NAME } from "@/src/brand";

function FriendRow({
  friend,
  last,
  onRemoved,
  onSafety,
}: {
  friend: RealFriend;
  last: boolean;
  onRemoved: () => void;
  onSafety: (msg: string) => void;
}) {
  useUiLanguage();
  const [busy, setBusy] = useState(false);
  const remove = () =>
    Alert.alert(
      uiText("{{v1}} arkadaşlarından çıkarılsın mı?", [friend.name]),
      uiText("İstersen sonra yeni bir davetle yeniden eklenebilirsiniz."),
      [
        { text: uiText("Vazgeç"), style: "cancel" },
        {
          text: uiText("Çıkar"),
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            const ok = await unfriend(friend.id);
            setBusy(false);
            if (ok) onRemoved();
            else Alert.alert(uiText("Çıkarılamadı"), uiText("Bağlantını kontrol edip yeniden dene."));
          },
        },
      ],
    );
  return (
    <View style={!last && s.friendLine}>
      <View style={s.friend}>
        <Image source={{ uri: friend.image }} style={s.friendImage} accessibilityIgnoresInvertColors />
        <View style={{ flex: 1 }}>
          <Text style={s.friendName} numberOfLines={1}>
            {friend.name}
          </Text>
          {friend.handle ? <Text style={s.friendHandle}>@{friend.handle}</Text> : null}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiText("{{v1}} arkadaşlarından çıkar", [friend.name])}
          disabled={busy}
          onPress={remove}
          hitSlop={8}
        >
          <Text style={[s.remove, busy && { opacity: 0.4 }]}>{uiText("Çıkar")}</Text>
        </Pressable>
      </View>
      <IntroControls name={friend.name} target={{ kind: "relationship", id: friend.id }}
        onDone={(a) => onSafety(a === "report" ? uiText("Bildirim gönderildi ve kişi engellendi.") : uiText("Kişi engellendi."))} />
    </View>
  );
}

export default function FriendsScreen() {
  useUiLanguage();
  const real = useIsRealAccount();
  const { age } = useProfileAge();
  const adult = age != null && age >= 18;
  const owner = useAccount((a) => a.userId);
  const [safety, setSafety] = useState<{ owner: string | null; text: string } | null>(null);
  const ready = useAccount((a) => a.ready);
  const { friends, loading, fetching, failed, refresh } = useFriends();
  const pending = usePendingInvite((st) => st.code);
  const [invite, setInvite] = useState<{ code: string; expiresAt: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [typed, setTyped] = useState("");

  // Back on this screen (e.g. after accepting an invite): reload the list.
  useFocusEffect(
    useCallback(() => {
      if (real) refresh();
    }, [real, refresh]),
  );

  const make = async () => {
    setCreating(true);
    setInviteError(null);
    const res = await createInvite();
    setCreating(false);
    if (res.ok) {
      haptic("success");
      setInvite({ code: res.code, expiresAt: res.expiresAt });
    } else {
      setInviteError(INVITE_ERROR_TEXT[res.error]);
    }
  };

  const shareLink = (code: string) =>
    Share.share({
      message: uiText("{{v1}}'da arkadaş olalım: {{v2}}\nKod: {{v3}}", [APP_NAME, inviteLink(code), groupCode(code)]),
    }).catch(() => undefined);
  // The share sheet's "Kopyala" copies the bare code.
  const shareCode = (code: string) => Share.share({ message: code }).catch(() => undefined);

  const typedCode = normalizeCode(typed);
  const openTyped = () => {
    if (typedCode.length >= 10) router.push(`/invite/${typedCode}`);
  };

  if (!backendEnabled) {
    return (
      <FrameScreen title={uiText("Arkadaşlar")} back>
        <Paper style={s.paper}>
          <Text style={s.note}>{uiText("Bu sürümde sunucu bağlı değil. Keşfet ve Birlikte, örnek kişilerle bu telefonda çalışıyor.")}</Text>
        </Paper>
      </FrameScreen>
    );
  }

  return (
    <FrameScreen title={uiText("Arkadaşlar")} back>
      {pending ? (
        <Appear index={0}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Bekleyen davet {{v1}}, devam et", [groupCode(pending)])}
            onPress={() => router.push(`/invite/${pending}`)}
          >
            {({ pressed }) => (
              <View style={[s.pending, pressed && { opacity: 0.8 }]}>
                <UserPlus size={18} color={frame.accentInk} weight="bold" />
                <Text style={s.pendingText}>{uiText("Bekleyen davet:") + " "}{groupCode(pending)}</Text>
                <Text style={s.pendingCta}>{uiText("Devam et")}</Text>
              </View>
            )}
          </Pressable>
        </Appear>
      ) : null}

      {ready && !real ? (
        <Appear index={1}>
          <Paper style={s.paper}>
            <AccountConnect
              returnTo="/invite"
              reason={uiText("Arkadaş davet etmek ve davet kabul etmek için hesabını Apple, Google ya da e-postayla bağla. Profilin ve karelerin aynı kalır.")}
            />
          </Paper>
        </Appear>
      ) : null}

      {ready && real ? (
        <Appear index={1}>
          <ProfileCompletion style={s.paper} />
        </Appear>
      ) : null}

      <Appear index={2}>
        <Paper style={s.paper}>
          <Caption style={s.firstCaption}>{uiText("Arkadaş davet et")}</Caption>
          {real && !adult ? <Text style={s.note}>{INVITE_ERROR_TEXT.age_restricted}</Text> : null}
          {invite && adult ? (
            <View style={s.codeBox}>
              <Text
                selectable
                style={s.code}
                accessibilityLabel={uiText("Davet kodu {{v1}}", [invite.code.split("").join(" ")])}
              >
                {groupCode(invite.code)}
              </Text>
              <Text style={s.codeHint}>{uiText("7 gün geçerli · tek kullanımlık · basılı tutup kopyalayabilirsin")}</Text>
              <View style={s.buttons}>
                <PillButton
                  label={uiText("Linki paylaş")}
                  icon={ShareNetwork}
                  onPress={() => shareLink(invite.code)}
                  style={s.grow}
                />
                <PillButton
                  label={uiText("Kodu kopyala")}
                  tone="light"
                  onPress={() => shareCode(invite.code)}
                  style={s.grow}
                />
              </View>
            </View>
          ) : (
            <Text style={s.note}>{uiText("Arkadaşın linke dokunur ya da kodu girer. Kabul edince ikiniz de birbirinizi listede görürsünüz.")}</Text>
          )}
          <PillButton
            label={invite ? uiText("Yeni davet oluştur") : uiText("Davet oluştur")}
            tone={invite ? "light" : "dark"}
            icon={UserPlus}
            disabled={!real || !adult}
            loading={creating}
            onPress={make}
            style={s.action}
          />
          {inviteError ? <Text style={s.error}>{inviteError}</Text> : null}

          <Caption style={s.caption}>{uiText("Davet kodu gir")}</Caption>
          <View style={s.enter}>
            <TextInput
              value={typed}
              onChangeText={setTyped}
              placeholder="ABCDE-FGHJK"
              placeholderTextColor={frame.faint}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
              accessibilityLabel={uiText("Davet kodu")}
              returnKeyType="go"
              onSubmitEditing={openTyped}
              style={s.input}
            />
            <PillButton label={uiText("Devam")} disabled={typedCode.length < 10} onPress={openTyped} />
          </View>
        </Paper>
      </Appear>

      <Appear index={3}>
        <Paper
          style={s.paper}
          title={uiText("Arkadaşların")}
          trailing={real ? (
            <View style={s.friendActions}>
              {friends.length > 0 ? <Text style={s.count}>{friends.length}</Text> : null}
              <PillButton
                label={uiText("Yenile")}
                icon={ArrowClockwise}
                tone="light"
                loading={fetching}
                onPress={() => void refresh({ cancelRefetch: false })}
                style={s.refresh}
              />
            </View>
          ) : null}
        >
          {safety && safety.owner === owner ? <Text style={s.note} accessibilityLiveRegion="polite">{safety.text}</Text> : null}
          {!real ? (
            <Text style={s.note}>{uiText("Hesabını bağladıktan sonra arkadaşların burada görünür.")}</Text>
          ) : loading ? (
            <Text style={s.note}>{uiText("Yükleniyor…")}</Text>
          ) : failed ? (
            <Text accessibilityLiveRegion="polite" style={s.note}>{uiText("Liste yüklenemedi. Yenile düğmesiyle tekrar dene.")}</Text>
          ) : friends.length ? (
            <View style={s.list}>
              {friends.map((f, i) => (
                <FriendRow
                  key={f.id}
                  friend={f}
                  last={i === friends.length - 1}
                  onRemoved={() => refresh()}
                  onSafety={(text) => setSafety({ owner, text })}
                />
              ))}
            </View>
          ) : (
            <Text style={s.note}>{uiText("Henüz arkadaşın yok. Bir davet oluşturup arkadaşınla paylaş.")}</Text>
          )}
        </Paper>
      </Appear>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 14, paddingBottom: 18, marginBottom: 10 },
  firstCaption: { marginTop: 4 },
  caption: { marginTop: 22 },
  note: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  error: { fontSize: 13, color: frame.danger, fontWeight: "600", marginTop: 8 },
  pending: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginHorizontal: 14,
    marginBottom: 10,
    paddingHorizontal: 14,
    minHeight: 48,
    borderRadius: 16,
    backgroundColor: frame.accent,
  },
  pendingText: { flex: 1, fontSize: 14, fontWeight: "700", color: frame.accentInk },
  pendingCta: { fontSize: 13, fontWeight: "700", color: frame.accentInk },
  codeBox: {
    gap: 6,
    padding: 14,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  code: {
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: 2,
    color: frame.ink,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  codeHint: { fontSize: 12, color: frame.muted, textAlign: "center" },
  buttons: { flexDirection: "row", gap: 8, marginTop: 6 },
  grow: { flex: 1 },
  action: { marginTop: 12 },
  enter: { flexDirection: "row", gap: 8, alignItems: "center" },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    fontSize: 17,
    fontWeight: "700",
    letterSpacing: 1,
    color: frame.ink,
  },
  count: { fontSize: 15, color: frame.muted, fontVariant: ["tabular-nums"] },
  friendActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  refresh: { paddingHorizontal: 12, minHeight: 44 },
  list: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 12,
  },
  friend: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  friendLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(0,0,0,0.12)" },
  friendImage: { width: 46, height: 46, borderRadius: 14, backgroundColor: "#C2D2C5" },
  friendName: { fontSize: 16, fontWeight: "700", color: frame.ink },
  friendHandle: { fontSize: 13, color: frame.muted },
  remove: { fontSize: 14, fontWeight: "600", color: frame.danger },
});
