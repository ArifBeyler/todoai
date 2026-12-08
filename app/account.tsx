import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Ayarlar > Hesap: how this phone's account is signed in. A guest (anonymous)
// account can be connected with Apple, Google or email and keeps its user id.
// A connected account can separately sign into another existing account.
import { router } from "expo-router";
import { useState } from "react";
import { Alert, Platform, StyleSheet, Text, View } from "react-native";
import { Trash, UserPlus } from "phosphor-react-native";
import { APP_NAME } from "@/src/brand";
import { deleteAccount } from "@/src/hooks/useAuth";
import { ProfileCompletion } from "@/src/profile/ProfileCompletion";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount, type Method } from "@/src/social/account";
import { AccountConnect, EmailConnect, GoogleConnect } from "@/src/social/AccountConnect";
import { googleEnabled } from "@/src/social/authLink";
import { Caption, FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { Appear } from "@/src/ui/motion";

const METHOD_LABEL: Record<Method, string> = { apple: "Apple", google: "Google", email: "E-posta" };

function notify(title: string, body: string) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") window.alert(`${title}\n\n${body}`);
    return;
  }
  Alert.alert(title, body);
}

// Two explicit steps: what goes, then a last "this cannot be undone".
function confirmDelete(onConfirm: () => void) {
  const first = {
    title: uiText("Hesabın silinsin mi?"),
    body: uiText("Profilin, karelerin, mesajların, etkinliklerin ve arkadaşlıkların sunucudan ve bu telefondan silinir. Pro aboneliğin varsa ayrıca App Store'dan iptal etmen gerekir."),
  };
  const second = {
    title: uiText("Emin misin?"),
    body: uiText("Bu işlem geri alınamaz. Hesabın kalıcı olarak silinecek."),
  };
  if (Platform.OS === "web") {
    if (typeof window === "undefined") return;
    if (window.confirm(`${first.title}\n\n${first.body}`) && window.confirm(`${second.title}\n\n${second.body}`)) onConfirm();
    return;
  }
  Alert.alert(first.title, first.body, [
    { text: uiText("Vazgeç"), style: "cancel" },
    {
      text: uiText("Devam et"),
      style: "destructive",
      onPress: () =>
        Alert.alert(second.title, second.body, [
          { text: uiText("Vazgeç"), style: "cancel" },
          { text: uiText("Kalıcı olarak sil"), style: "destructive", onPress: onConfirm },
        ]),
    },
  ]);
}

export default function AccountScreen() {
  useUiLanguage();
  const ready = useAccount((a) => a.ready);
  const methods = useAccount((a) => a.methods);
  const email = useAccount((a) => a.email);
  const real = useIsRealAccount();
  const [deleting, setDeleting] = useState(false);

  const runDelete = async () => {
    setDeleting(true);
    const result = await deleteAccount();
    setDeleting(false);
    if (result === "deleted") {
      router.replace("/auth");
      return;
    }
    notify(uiText("Hesap silinemedi"), uiText("Bağlantını kontrol edip tekrar dene. Hesabın ve bilgilerin değişmedi."));
  };

  if (!backendEnabled) {
    return (
      <FrameScreen title={uiText("Hesap")} back>
        <Paper style={s.paper}>
          <Text style={s.note}>{uiText("Bu sürümde sunucu bağlı değil. Her şey bu telefonda kalıyor.")}</Text>
        </Paper>
      </FrameScreen>
    );
  }

  return (
    <FrameScreen title={uiText("Hesap")} back>
      <Appear index={0}>
        <Paper style={s.paper}>
          <Caption style={s.firstCaption}>{uiText("Durum")}</Caption>
          {!ready ? (
            <Text style={s.note}>{uiText("Yükleniyor…")}</Text>
          ) : real ? (
            <View style={s.gap}>
              <Text style={s.title}>{uiText("Hesabın bağlı")}</Text>
              <Text style={s.note}>
                {methods.map((m) => uiText(METHOD_LABEL[m])).join(" · ")}
                {email && methods.includes("email") ? ` · ${email}` : ""}
              </Text>
            </View>
          ) : (
            <View style={s.gap}>
              <Text style={s.title}>{uiText("Misafir hesap")}</Text>
              <Text style={s.note}>{uiText("Görevlerin ve karelerin bu telefonda. Arkadaş eklemek için hesabını bağla.")}</Text>
            </View>
          )}
        </Paper>
      </Appear>

      {ready && !real ? (
        <Appear index={1}>
          <Paper style={s.paper}>
            <AccountConnect
              returnTo="/account"
              reason={uiText("Apple, Google ya da e-postayla bağla. {{v1}} hesabın, profilin ve karelerin aynı kalır.", [APP_NAME])}
            />
          </Paper>
        </Appear>
      ) : null}

      {ready && real ? (
        <Appear index={1}>
          {/* Right after connecting: optional private details, once the profile is bound to this account. */}
          <>
          <ProfileCompletion style={s.paper} />
          <Paper style={s.paper}>
            <Caption style={s.firstCaption}>{uiText("Başka bir hesaba geç")}</Caption>
            <Text style={s.note}>{uiText("Daha önce açtığın başka bir") + " "}{APP_NAME}{" " + uiText("hesabına giriş yapabilirsin. Önce onay isteriz.")}</Text>
            <View style={s.gap}>
              <EmailConnect mode="signin" allowLink={false} returnTo="/account" />
            </View>
            {googleEnabled && !methods.includes("google") ? (
              <View style={s.gap}>
                <Text style={s.note}>{uiText("Google'ı bu hesaba ekleyebilirsin. Google başka bir") + " "}{APP_NAME}{" " + uiText("hesabına bağlıysa geçmeden önce sorarız.")}</Text>
                <GoogleConnect />
              </View>
            ) : null}
          </Paper>
          </>
        </Appear>
      ) : null}

      <Appear index={2}>
        <Paper style={s.paper}>
          <PillButton
            label={uiText("Arkadaşlar ve davetler")}
            icon={UserPlus}
            tone="light"
            onPress={() => router.push("/invite")}
          />
        </Paper>
      </Appear>

      {ready ? (
        <Appear index={3}>
          <Paper style={s.paper}>
            <Caption style={s.firstCaption}>{uiText("Hesabı sil")}</Caption>
            <Text style={s.note}>
              {uiText("Profilin, karelerin, mesajların, etkinliklerin ve arkadaşlıkların kalıcı olarak silinir. Geri alınamaz.")}
            </Text>
            <View style={s.gap}>
              <PillButton
                label={uiText("Hesabımı sil")}
                icon={Trash}
                tone="danger"
                loading={deleting}
                disabled={deleting}
                onPress={() => confirmDelete(runDelete)}
              />
            </View>
          </Paper>
        </Appear>
      ) : null}
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 14, paddingBottom: 18, marginBottom: 10 },
  firstCaption: { marginTop: 4 },
  gap: { gap: 8, marginTop: 6 },
  title: { fontSize: 17, fontWeight: "700", color: frame.ink },
  note: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
});
