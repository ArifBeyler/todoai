import { useEffect, useRef, type ReactNode } from "react";
import { Animated, Easing, Image, Modal, Pressable, StyleSheet, useWindowDimensions, Text, View, type ImageSourcePropType } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { uiText } from "@/src/i18n/uiCopy";

import { useSafeAreaInsets } from "react-native-safe-area-context";

import { frame } from "@/src/ui/frame";

const paper = "#FFFEFA";
const ink = "#151922";
const bars = [2,1,3,1,2,4,1,1,3,2,1,4,2,2,1,3,1,4,1,2,3,1,2,1,4,2,1,3,1,2,4,1];

function Perforation() {
  return <View accessible={false} style={s.seam}>
    <View style={s.dash} /><View style={[s.notch, { left: -8 }]} /><View style={[s.notch, { right: -8 }]} />
  </View>;
}

export function TicketScreen({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  return <Modal visible presentationStyle="fullScreen" supportedOrientations={["portrait"]}
    statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={[s.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={s.column}>
        <View style={s.header}>
          <Pressable accessibilityRole="button" accessibilityLabel={uiText("Etkinliği kapat")} onPress={onClose} style={s.back}>
            <Text style={s.arrow}>‹</Text>
          </Pressable>
          <Text style={s.heading}>{uiText("Etkinlik bileti")}</Text>
        </View>
        {children}
      </View>
    </View>
  </Modal>;
}

export function EventTicket({ title, cover, kind, when, where, joined, tear, children }: {
  title: string; cover: ImageSourcePropType; kind: string; when: string; where: string;
  joined: boolean; tear: number; children?: ReactNode;
}) {
  const { height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    progress.setValue(0);
    if (!tear || reduced) return;
    const animation = Animated.timing(progress, {
      toValue: 1, duration: 880, easing: Easing.inOut(Easing.cubic), useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [tear, reduced, progress]);
  const moving = joined && tear > 0 && !reduced;
  return <View style={s.backdrop}>
    <View style={s.body}>
      <Image source={cover} style={[s.cover, { height: Math.max(135, Math.min(320, height * 0.27)) }]} accessible={false} />
      <Text style={s.kind}>{kind}</Text>
      <Text accessibilityRole="header" style={s.title}>{title}</Text>
      <Perforation />
      <View style={s.fields}>
        <View style={s.field}><Text style={s.label}>{uiText("Tarih")}</Text><Text style={s.value}>{when}</Text></View>
        <View style={s.field}><Text style={s.label}>{uiText("Buluşma yeri")}</Text><Text style={s.value}>{where}</Text></View>
      </View>
      {children}
      <Perforation />
    </View>
    <Animated.View style={[s.stub, { transform: [
      { translateY: moving ? progress.interpolate({ inputRange: [0, 0.45, 0.75, 1], outputRange: [0, 4, 15, 7] }) : joined ? 7 : 0 },
      { rotate: moving ? progress.interpolate({ inputRange: [0, 0.48, 0.78, 1], outputRange: ["0deg","-3deg","1.6deg","0deg"] }) : "0deg" },
    ] }]}>
      {joined && <View aria-hidden pointerEvents="none" style={s.tornEdge}>
        {bars.map((_, i) => <View key={i} style={s.fiber} />)}
      </View>}
      <Text accessibilityLiveRegion="polite" style={s.stubLabel}>{joined ? uiText("Katılımın kayıtlı.") : uiText("Etkinlik bileti")}</Text>
      <View aria-hidden style={s.barcode}>{bars.map((width, i) =>
        <View key={i} style={{ flex: width, height: "100%", backgroundColor: ink }} />)}</View>
    </Animated.View>
  </View>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  column: { flex: 1, width: "100%", maxWidth: 540, alignSelf: "center" },
  header: { height: 54, justifyContent: "center", alignItems: "center" },
  back: { position: "absolute", left: 14, top: 5, width: 44, height: 44, borderRadius: 22, backgroundColor: frame.canvasButton, alignItems: "center", justifyContent: "center" },
  arrow: { color: "white", fontSize: 34, lineHeight: 38 },
  heading: { color: "white", fontSize: 17, fontWeight: "700" },
  backdrop: { flexGrow: 1, backgroundColor: frame.canvas, padding: 14, paddingBottom: 22 },
  body: { flexGrow: 1, justifyContent: "space-between", backgroundColor: paper, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: "hidden" },
  cover: { margin: 7, alignSelf: "stretch", borderRadius: 16, backgroundColor: frame.insetSoft },
  kind: { color: frame.muted, fontWeight: "600", fontSize: 11, textAlign: "center", marginTop: 1 },
  title: { color: ink, fontSize: 22, fontWeight: "800", textAlign: "center", paddingHorizontal: 16, paddingBottom: 5 },
  seam: { height: 12, justifyContent: "center", overflow: "hidden" },
  dash: { marginHorizontal: 15, height: 0, borderWidth: 0.8, borderStyle: "dashed", borderColor: frame.faint },
  notch: { position: "absolute", width: 16, height: 16, top: -2, borderRadius: 8, backgroundColor: frame.canvas },
  fields: { gap: 14, paddingHorizontal: 20, paddingVertical: 10 },
  field: { gap: 3 },
  label: { color: frame.muted, fontSize: 11 },
  value: { color: ink, fontSize: 14, fontWeight: "600" },
  stub: { backgroundColor: paper, paddingHorizontal: 23, paddingTop: 4, paddingBottom: 12, borderBottomLeftRadius: 22, borderBottomRightRadius: 22 },
  tornEdge: { position: "absolute", top: -2, left: 3, right: 3, height: 4, flexDirection: "row", justifyContent: "space-around" },
  fiber: { width: 4, height: 4, backgroundColor: paper, transform: [{ rotate: "45deg" }] },
  stubLabel: { color: frame.inkSoft, fontSize: 11, textAlign: "center", marginBottom: 5 },
  barcode: { height: 42, flexDirection: "row", gap: 3 },
});
