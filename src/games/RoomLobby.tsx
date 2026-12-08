import { roomInviteUrl, gameRooms, isRoomCode } from "./roomInvite";
import { useState, type ReactNode } from "react";
import {
  View,
  Text,
  Pressable,
  TextInput,
  Platform,
  Share,
  StyleSheet,
  useWindowDimensions,
} from "react-native";
import {
  IdentificationCard,
  Trophy,
  Detective,
  Lightning,
  Key,
  ArrowLeft,
  BookOpen,
  CaretDown,
  CaretUp,
  UsersThree,
  PaperPlaneTilt,
} from "phosphor-react-native";
import Svg, { Path } from "react-native-svg";
import { uiText } from "@/src/i18n/uiCopy";
import { frame, PillButton } from "@/src/ui/frame";
import { DiagonalChoice } from "@/src/ui/DiagonalChoice";

const games = {
  who: IdentificationCard,
  cups: Trophy,
  odd: Detective,
  truth: Lightning,
};
type Game = keyof typeof games;
export function RoomEntrance({
  game,
  entry,
  onEntry,
  busy,
  onCreate,
  onJoin,
  children,
}: {
  game: Game;
  entry: string;
  onEntry: (v: string) => void;
  busy: boolean;
  onCreate: () => void;
  onJoin: () => void;
  children: ReactNode;
}) {
  const [join, setJoin] = useState(false),
    [rules, setRules] = useState(false);
  const { height, fontScale } = useWindowDimensions();
  const valid = isRoomCode(entry);
  return (
    <View style={s.stack}>
      {join ? (
        <View style={s.panel}>
          <View style={s.top}>
            <View style={s.darkIcon}>
              <Key color={frame.accent} size={28} />
            </View>
            <Pressable
              style={s.circle}
              accessibilityRole="button"
              accessibilityLabel={uiText("Oda seçimine dön")}
              disabled={busy}
              onPress={() => setJoin(false)}
            >
              <ArrowLeft size={21} />
            </Pressable>
          </View>
          <Text style={s.heading}>{uiText("Kodla katıl")}</Text>
          <Text style={s.label}>{uiText("Oda kodu")}</Text>
          <TextInput
            accessibilityLabel={uiText("Oda kodu")}
            value={entry}
            onChangeText={(v) =>
              onEntry(
                v
                  .toUpperCase()
                  .replace(/[^A-Z0-9]/g, "")
                  .slice(0, 10),
              )
            }
            autoFocus
            autoCapitalize="characters"
            autoCorrect={false}
            placeholder="A1B2C3D4E5"
            placeholderTextColor="#777A71"
            style={s.input}
            returnKeyType="go"
            onSubmitEditing={() => {
              if (valid && !busy) onJoin();
            }}
          />
          <PillButton
            label={uiText("Kodla katıl")}
            disabled={!valid || busy}
            onPress={onJoin}
          />
        </View>
      ) : (
        <View
          style={{
            height: Math.max(
              355,
              Math.min(height * 0.58, 505),
              fontScale * 255,
            ),
          }}
        >
          <DiagonalChoice
            disabled={busy}
            first={{
              label: uiText("Oda oluştur"),
              icon: games[game],
              onPress: onCreate,
            }}
            second={{
              label: uiText("Kodla katıl"),
              icon: Key,
              onPress: () => setJoin(true),
            }}
          />
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: rules }}
        onPress={() => setRules(!rules)}
        style={s.rules}
      >
        <BookOpen size={23} color={frame.accent} />
        <Text style={s.ruleLabel}>{uiText("Nasıl oynanır?")}</Text>
        {rules ? (
          <CaretUp color={frame.onCanvas} size={18} />
        ) : (
          <CaretDown color={frame.onCanvas} size={18} />
        )}
      </Pressable>
      {rules && <View style={s.panel}>{children}</View>}
    </View>
  );
}
export function WaitingRoom({
  game,
  code,
  names,
  count,
  host,
  ready,
  busy,
  onStart,
}: {
  game: Game;
  code: string;
  names: (string | null)[];
  count: number;
  host: boolean;
  ready: boolean;
  busy: boolean;
  onStart: () => void;
}) {
  const Icon = games[game];
  const capacity = game === "odd" ? 6 : 2;
  return (
    <View style={s.stack}>
      <View style={s.ticket}>
        <Svg
          pointerEvents="none"
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
          viewBox="0 0 360 220"
          preserveAspectRatio="none"
        >
          <Path d="M232 220 L362 14 L362 220Z" fill="#B0D960" />
          <Path d="M254 220 L362 49 L362 220Z" fill="#A6CF57" />
        </Svg>
        <View style={s.top}>
          <View style={s.darkIcon}>
            <Icon weight="duotone" color={frame.accent} size={32} />
          </View>
          <Text style={s.count}>
            {count} / {capacity}
          </Text>
        </View>
        <Text style={s.label}>{uiText("Oda kodu")}</Text>
        <Text
          selectable
          testID={game + "-code"}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={s.code}
        >
          {code}
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            const url = roomInviteUrl(game, code);
            const message = uiText(gameRooms[game].title) + " · " + code;
            void Share.share(
              Platform.OS === "ios"
                ? { message, url }
                : { message: message + "\n" + url },
            );
          }}
          style={s.share}
        >
          <PaperPlaneTilt size={19} color={frame.paper} />
          <Text style={s.shareText}>{uiText("Oda davetini paylaş")}</Text>
        </Pressable>
      </View>
      <View style={s.panel}>
        <View style={s.line}>
          <UsersThree size={26} color={frame.ink} />
          <Text style={s.section}>{uiText("Oyuncular")}</Text>
        </View>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={s.person}>
            <View style={s.initial}>
              <Text style={s.bold}>{names[i]?.trim().charAt(0) || "•"}</Text>
            </View>
            <Text style={s.personName}>{names[i] || uiText("Oyuncu")}</Text>
            {i === 0 && <Text style={s.label}>{uiText("Oda sahibi")}</Text>}
          </View>
        ))}
        {!ready && (
          <Text style={s.status}>
            {uiText(
              game === "odd"
                ? "Başlamak için en az 3 oyuncu gerekiyor."
                : "İkinci oyuncu bekleniyor…",
            )}
          </Text>
        )}
        {host && ready && (
          <PillButton
            label={uiText("Oyunu başlat")}
            disabled={busy}
            onPress={onStart}
          />
        )}
        {!host && ready && (
          <Text style={s.status}>{uiText("Oda sahibi oyunu başlatacak.")}</Text>
        )}
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  stack: { gap: 12 },
  panel: {
    backgroundColor: frame.paper,
    borderRadius: 25,
    padding: 20,
    gap: 12,
  },
  ticket: {
    backgroundColor: frame.accent,
    borderRadius: 26,
    padding: 22,
    gap: 8,
    overflow: "hidden",
  },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  darkIcon: {
    width: 54,
    height: 54,
    borderRadius: 17,
    backgroundColor: frame.ink,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ rotate: "-4deg" }],
    boxShadow: "0px 4px 7px rgba(18,30,8,.18)",
  },
  circle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
  },
  heading: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1.4,
    color: frame.ink,
  },
  label: { fontSize: 13, fontWeight: "700", color: frame.inkSoft },
  count: { fontSize: 16, fontWeight: "800", color: frame.ink },
  code: {
    fontSize: 37,
    fontWeight: "800",
    letterSpacing: 1.4,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  input: {
    backgroundColor: "white",
    borderRadius: 15,
    padding: 14,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 1.5,
    color: frame.ink,
  },
  rules: {
    backgroundColor: frame.canvasRaised,
    padding: 17,
    borderRadius: 19,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ruleLabel: {
    flex: 1,
    color: frame.onCanvas,
    fontSize: 17,
    fontWeight: "700",
  },
  line: { flexDirection: "row", gap: 8, alignItems: "center" },
  section: { fontSize: 21, color: frame.ink, fontWeight: "800" },
  share: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    minHeight: 44,
    backgroundColor: frame.ink,
    borderRadius: 22,
    marginTop: 9,
  },
  shareText: { fontWeight: "700", color: frame.paper },
  person: { flexDirection: "row", alignItems: "center", gap: 10 },
  initial: {
    width: 35,
    height: 35,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#DBDDCF",
  },
  bold: { fontWeight: "800", color: frame.ink },
  personName: { flex: 1, fontSize: 17, fontWeight: "600", color: frame.ink },
  status: { fontSize: 15, color: frame.inkSoft },
});
