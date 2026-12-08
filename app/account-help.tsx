import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Appear } from "@/src/ui/motion";
import { FrameScreen, Paper, frame } from "@/src/ui/frame";
import { EmailConnect } from "@/src/social/AccountConnect";
import { backendEnabled } from "@/src/services/supabase";
import { Text, StyleSheet } from "react-native";

export default function AccountHelp() {
  useUiLanguage();
  return (
    <FrameScreen back title={uiText("Hesabımı kurtar")}>
      <Appear index={0}>
        <Paper title={uiText("Şifremi unuttum")}>
          <Text style={s.body}>{uiText("Crushdot e-posta girişinde şifre kullanmaz. Hesabına bağlı adrese tek kullanımlık bir giriş bağlantısı gönderebilirsin. En son gelen bağlantıyı bu telefonda aç.")}</Text>
          {backendEnabled && <EmailConnect mode="signin" allowLink={false} returnTo="/auth" />}
        </Paper>
      </Appear>
      <Appear index={1}>
        <Paper title={uiText("Bağlantı gelmedi mi?")}>
          <Text style={s.body}>{uiText("Adresi ve spam klasörünü kontrol et. Süresi dolduysa yeni bir bağlantı iste. Apple veya Google ile kayıt olduysan giriş ekranındaki aynı yöntemi kullan.")}</Text>
        </Paper>
      </Appear>
    </FrameScreen>
  );
}
const s = StyleSheet.create({ body: { color: frame.inkSoft, fontSize: 15, lineHeight: 22, marginBottom: 12 } });
