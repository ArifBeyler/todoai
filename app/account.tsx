// Ayarlar > Hesap: how this phone's account is signed in. A guest (anonymous)
// account can be connected with Apple, Google or email and keeps its user id.
// A connected account can separately sign into another existing account.
import { router } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import { UserPlus } from "phosphor-react-native";
import { APP_NAME } from "@/src/brand";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount, type Method } from "@/src/social/account";
import { AccountConnect, EmailConnect, GoogleConnect } from "@/src/social/AccountConnect";
import { googleEnabled } from "@/src/social/authLink";
import { Caption, FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { Appear } from "@/src/ui/motion";

const METHOD_LABEL: Record<Method, string> = { apple: "Apple", google: "Google", email: "E-posta" };

export default function AccountScreen() {
  const ready = useAccount((a) => a.ready);
  const methods = useAccount((a) => a.methods);
  const email = useAccount((a) => a.email);
  const real = useIsRealAccount();

  if (!backendEnabled) {
    return (
      <FrameScreen title="Hesap" back>
        <Paper style={s.paper}>
          <Text style={s.note}>Bu sürümde sunucu bağlı değil. Her şey bu telefonda kalıyor.</Text>
        </Paper>
      </FrameScreen>
    );
  }

  return (
    <FrameScreen title="Hesap" back>
      <Appear index={0}>
        <Paper style={s.paper}>
          <Caption style={s.firstCaption}>Durum</Caption>
          {!ready ? (
            <Text style={s.note}>Yükleniyor…</Text>
          ) : real ? (
            <View style={s.gap}>
              <Text style={s.title}>Hesabın bağlı</Text>
              <Text style={s.note}>
                {methods.map((m) => METHOD_LABEL[m]).join(" · ")}
                {email && methods.includes("email") ? ` · ${email}` : ""}
              </Text>
            </View>
          ) : (
            <View style={s.gap}>
              <Text style={s.title}>Misafir hesap</Text>
              <Text style={s.note}>
                Görevlerin ve karelerin bu telefonda. Arkadaş eklemek için hesabını bağla.
              </Text>
            </View>
          )}
        </Paper>
      </Appear>

      {ready && !real ? (
        <Appear index={1}>
          <Paper style={s.paper}>
            <AccountConnect
              returnTo="/account"
              reason={`Apple, Google ya da e-postayla bağla. ${APP_NAME} hesabın, profilin ve karelerin aynı kalır.`}
            />
          </Paper>
        </Appear>
      ) : null}

      {ready && real ? (
        <Appear index={1}>
          <Paper style={s.paper}>
            <Caption style={s.firstCaption}>Başka bir hesaba geç</Caption>
            <Text style={s.note}>
              Daha önce açtığın başka bir {APP_NAME} hesabına giriş yapabilirsin. Önce onay isteriz.
            </Text>
            <View style={s.gap}>
              <EmailConnect mode="signin" allowLink={false} returnTo="/account" />
            </View>
            {googleEnabled && !methods.includes("google") ? (
              <View style={s.gap}>
                <Text style={s.note}>
                  Google'ı bu hesaba ekleyebilirsin. Google başka bir {APP_NAME} hesabına bağlıysa geçmeden önce
                  sorarız.
                </Text>
                <GoogleConnect />
              </View>
            ) : null}
          </Paper>
        </Appear>
      ) : null}

      <Appear index={2}>
        <Paper style={s.paper}>
          <PillButton
            label="Arkadaşlar ve davetler"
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
