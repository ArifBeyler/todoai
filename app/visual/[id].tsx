import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { router, useLocalSearchParams } from "expo-router";
import { Image, StyleSheet, Text, View } from "react-native";
import { useMemo } from "react";
import { CheckCircle, X } from "phosphor-react-native";
import { useTodoStore } from "@state/useTodoStore";
import {
  EmptyNote,
  FrameScreen,
  IconButton,
  Inset,
  Paper,
  PillButton,
  frame,
  frameText,
} from "@/src/ui/frame";

export default function VisualDetailScreen() {
  useUiLanguage();
  const params = useLocalSearchParams<{ id: string }>();
  const { visuals, todos } = useTodoStore();
  const visual = useMemo(() => visuals.find((item) => item.id === params.id), [params.id, visuals]);
  const close = () => router.back();
  const closeButton = <IconButton icon={X} label={uiText("Kapat")} onPress={close} />;

  if (!visual) {
    return (
      <FrameScreen title={uiText("Görsel Detayı")} right={closeButton}>
        <Paper>
          <EmptyNote
            title={uiText("Görsel bulunamadı.")}
            action={<PillButton label={uiText("Geri dön")} onPress={close} />}
          />
        </Paper>
      </FrameScreen>
    );
  }

  const linkedTodos = todos.filter((todo) => visual.todoIds.includes(todo.id));
  const dateLabel = new Date(visual.createdAt).toLocaleDateString(appLocale(), {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <FrameScreen title={uiText("Görsel Detayı")} right={closeButton}>
      <Text style={[frameText.onCanvas, styles.date]}>{dateLabel}</Text>

      <View style={styles.imageFrame}>
        <Image
          source={{ uri: visual.imageUrl }}
          style={styles.image}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          accessibilityLabel={uiText("{{v1}} tarihli görsel", [dateLabel])}
        />
      </View>

      <Paper title={uiText("Bu görsele dahil görevler")}>
        {linkedTodos.length === 0 ? (
          <EmptyNote title={uiText("Bu görselde kayıtlı görev bulunmuyor.")} />
        ) : (
          <Inset>
            {linkedTodos.map((todo, index) => (
              <View
                key={todo.id}
                style={[styles.todoRow, index < linkedTodos.length - 1 && styles.todoRowLine]}
              >
                <CheckCircle size={20} color={frame.success} weight="fill" />
                <Text style={styles.todoText}>{todo.title}</Text>
              </View>
            ))}
          </Inset>
        )}
        <View style={styles.footer}>
          <PillButton label={uiText("Kapat")} onPress={close} />
        </View>
      </Paper>
    </FrameScreen>
  );
}

const styles = StyleSheet.create({
  date: { marginHorizontal: 16, marginTop: -6, marginBottom: 14 },
  imageFrame: {
    marginHorizontal: 6,
    marginBottom: 5,
    borderRadius: frame.radiusPaper,
    overflow: "hidden",
    backgroundColor: frame.canvasRaised,
    aspectRatio: 1,
  },
  image: { width: "100%", height: "100%" },
  todoRow: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  todoRowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  todoText: { flex: 1, fontSize: 15, fontWeight: "500", color: frame.ink },
  footer: { marginTop: 16 },
});
