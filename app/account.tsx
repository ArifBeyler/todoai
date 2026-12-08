import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Ayarlar > Hesap: how this phone's account is signed in. A guest (anonymous)
// account can be connected with Apple, Google or email and keeps its user id.
// A connected account can separately sign into another existing account.
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { UserPlus } from "phosphor-react-native";
import { APP_NAME } from "@/src/brand";
import { ProfileCompletion } from "@/src/profile/ProfileCompletion";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount, type Method } from "@/src/social/account";
import { AccountConnect, EmailConnect, GoogleConnect } from "@/src/social/AccountConnect";
import { googleEnabled } from "@/src/social/authLink";
import { Caption, FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { Appear } from "@/src/ui/motion";

const METHOD_LABEL: Record<Method, string> = { apple: "Apple", google: "Google", email: "E-posta" };

export default function AccountScreen() {
  useUiLanguage();
  const ready = useAccount((a) => a.ready);
  const methods = useAccount((a) => a.methods);
  const email = useAccount((a) => a.email);
  const real = useIsRealAccount();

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
