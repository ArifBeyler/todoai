import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useCallback } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ArrowCounterClockwise, WarningCircle, X } from "phosphor-react-native";
import { radius, semantic, shadow, spacing } from "@/src/ui/tokens";

type GenerationErrorSheetProps = {
  visible: boolean;
  errorType: "generation_failed" | "photo_quality" | "network" | "timeout";
  onRetry: () => void;
  onClose: () => void;
};

const ERROR_CONFIG = {
  generation_failed: {
    get title() { return uiText("Görsel oluşturulamadı"); },
    get message() { return uiText("Yapay zekâ şu an görseli üretemedi. Endişelenme, otomatik olarak tekrar deneniyor."); },
    get retryLabel() { return uiText("Tekrar Dene"); },
    showRetry: true,
  },
  photo_quality: {
    get title() { return uiText("Fotoğraf kalitesi yetersiz"); },
    get message() { return uiText("Yüklediğin fotoğraf yeterince net değil. Lütfen iyi aydınlatılmış, net bir selfie dene."); },
    get retryLabel() { return uiText("Yeni Fotoğraf Yükle"); },
    showRetry: true,
  },
  network: {
    get title() { return uiText("Bağlantı sorunu"); },
    get message() { return uiText("İnternet bağlantında bir sorun var gibi görünüyor. Bağlantını kontrol edip tekrar dene."); },
    get retryLabel() { return uiText("Tekrar Dene"); },
    showRetry: true,
  },
  timeout: {
    get title() { return uiText("İşlem zaman aşımına uğradı"); },
    get message() { return uiText("Sunucu yanıt vermedi. Genellikle birkaç dakika içinde düzelir. Otomatik yeniden deneme zamanlandı."); },
    get retryLabel() { return uiText("Şimdi Dene"); },
    showRetry: true,
  },
} as const;

export const GenerationErrorSheet = ({
  visible,
  errorType,
  onRetry,
  onClose,
}: GenerationErrorSheetProps) => {
  useUiLanguage();
  const config = ERROR_CONFIG[errorType];

  const handleRetry = useCallback(() => {
    onRetry();
    onClose();
  }, [onRetry, onClose]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.card, shadow.soft]}>
          <TouchableOpacity
            style={styles.closeButton}
            onPress={onClose}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={uiText("Kapat")}
          >
            <X size={16} color={semantic.textSecondary} />
          </TouchableOpacity>

          <View style={styles.iconWrap}>
            <WarningCircle
              size={36}
              color={semantic.danger}
              weight="fill"
            />
          </View>

          <Text style={styles.title}>{config.title}</Text>
          <Text style={styles.message}>{config.message}</Text>

          {config.showRetry && (
            <TouchableOpacity
              style={[styles.retryButton, shadow.soft]}
              onPress={handleRetry}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={config.retryLabel}
            >
              <ArrowCounterClockwise
                size={16}
                color={semantic.textOnDark}
                weight="bold"
              />
              <Text style={styles.retryButtonText}>{config.retryLabel}</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={styles.dismissButton}
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={uiText("Kapat")}
          >
            <Text style={styles.dismissButtonText}>{uiText("Tamam")}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: spacing.xl,
  },
  card: {
    width: "100%",
    borderRadius: radius.xl,
    backgroundColor: semantic.screenSurface,
    padding: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  closeButton: {
    position: "absolute",
    right: spacing.md,
    top: spacing.md,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#F4F3F1",
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrap: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#FEEDED",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xxs,
  },
  title: {
    fontSize: 20,
    fontWeight: "700",
    color: semantic.textPrimary,
    textAlign: "center",
  },
  message: {
    fontSize: 14,
    color: semantic.textSecondary,
    textAlign: "center",
    lineHeight: 20,
  },
  retryButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: radius.lg,
    backgroundColor: semantic.heroStart,
    paddingVertical: 16,
    marginTop: spacing.xs,
  },
  retryButtonText: {
    color: semantic.textOnDark,
    fontSize: 16,
    fontWeight: "700",
  },
  dismissButton: {
    alignItems: "center",
    paddingVertical: 8,
  },
  dismissButtonText: {
    color: semantic.textSecondary,
    fontSize: 14,
    fontWeight: "600",
  },
});
