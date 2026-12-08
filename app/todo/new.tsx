import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { LinearGradient } from "expo-linear-gradient";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Barbell,
  Bell,
  BookOpen,
  Briefcase,
  CalendarBlank,
  Clock,
  Heartbeat,
  Target,
} from "phosphor-react-native";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { useTodoStore } from "@state/useTodoStore";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { scheduleLocalNotification } from "@/src/services/pushNotifications";
import { resolveTodoIcon, type ManualTodoIcon } from "@/src/utils/resolveTodoIcon";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import {
  Caption,
  FrameScreen,
  Inset,
  Paper,
  PillButton,
  Row,
  frame,
} from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { useFinishCreation } from "@/src/todos/creation";

type CreationMode = "habit" | "task";
type RepeatOption = "daily" | "weekdays" | "weekly" | "weekend";
type IconName = ManualTodoIcon;
type PickerMode = "date" | "time";

const MODE_SEGMENTS = [
  { key: "task", get label() { return uiText("Görev"); } },
  { key: "habit", get label() { return uiText("Alışkanlık"); } },
];

const ICON_OPTIONS = [
  { icon: "barbell" as IconName, get label() { return uiText("Spor"); }, category: "sports" },
  { icon: "briefcase" as IconName, get label() { return uiText("Kariyer"); }, category: "work" },
  { icon: "book" as IconName, get label() { return uiText("Öğrenme"); }, category: "education" },
  { icon: "heartbeat" as IconName, get label() { return uiText("Sağlık"); }, category: "health" },
  { icon: "target" as IconName, get label() { return uiText("Hedef"); }, category: "other" },
];

const COLOR_OPTIONS = [
  "#D6D7DC",
  "#CCD1D8",
  "#C8D0D9",
  "#C9D5CF",
  "#D3CFDA",
  "#CFD3DA",
  "#CAD3CF",
  "#D3D4D8",
  "rainbow",
] as const;

const REPEAT_OPTIONS: { key: RepeatOption; label: string }[] = [
  { key: "daily", get label() { return uiText("Her Gün"); } },
  { key: "weekdays", get label() { return uiText("Hafta içi"); } },
  { key: "weekly", get label() { return uiText("Haftalık"); } },
  { key: "weekend", get label() { return uiText("Hafta Sonu"); } },
];
const INITIAL_VISIBLE_COUNT = 5;
const LOAD_MORE_STEP = 5;

const getPreviewColor = (value: (typeof COLOR_OPTIONS)[number]) => {
  if (value === "rainbow") return "#D4D4D8";
  return value;
};

const renderIcon = (icon: IconName, color: string, size = 20) => {
  switch (icon) {
    case "barbell":
      return <Barbell size={size} color={color} weight="duotone" />;
    case "briefcase":
      return <Briefcase size={size} color={color} weight="duotone" />;
    case "book":
      return <BookOpen size={size} color={color} weight="duotone" />;
    case "heartbeat":
      return <Heartbeat size={size} color={color} weight="duotone" />;
    case "target":
      return <Target size={size} color={color} weight="duotone" />;
    default:
      return null;
  }
};

/**
 * Springs a value 0 → 1 each time `key` changes (never on first render).
 * Under the system Reduce Motion setting it jumps straight to 1; any running
 * spring is stopped on the next change or on unmount.
 */
function useSpringOnChange(key: string, friction: number, tension: number, reduceMotion: boolean) {
  const value = useRef(new Animated.Value(1)).current;
  const previousKey = useRef(key);

  useEffect(() => {
    if (previousKey.current === key) return;
    previousKey.current = key;
    if (reduceMotion) {
      value.setValue(1);
      return;
    }
    value.setValue(0);
    const spring = Animated.spring(value, { toValue: 1, friction, tension, useNativeDriver: true });
    spring.start();
    return () => {
      // Never leave the preview half-faded when a spring is cut short.
      spring.stop();
      value.setValue(1);
    };
  }, [key, friction, tension, reduceMotion, value]);

  return value;
}

// Visual styles live on the inner View: NativeWind's Pressable wrapper drops
// function-form `style` on iOS, so the press feedback is a spring scale only.
const BounceTouchable = ({
  onPress,
  style,
  children,
  disabled,
  accessibilityLabel,
  accessibilityState,
}: {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
}) => {
  useUiLanguage();
  const scale = useRef(new Animated.Value(1)).current;

  const handlePressIn = useCallback(() => {
    Animated.spring(scale, {
      toValue: 0.92,
      friction: 8,
      tension: 200,
      useNativeDriver: true,
    }).start();
  }, [scale]);

  const handlePressOut = useCallback(() => {
    Animated.spring(scale, {
      toValue: 1,
      friction: 4,
      tension: 160,
      useNativeDriver: true,
    }).start();
  }, [scale]);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled}
        hitSlop={2}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityState={{ ...accessibilityState, disabled: !!disabled }}
      >
        <View style={style}>{children}</View>
      </Pressable>
    </Animated.View>
  );
};

/** Small text action used in group headers ("Tümünü Gör"). */
const TextAction = ({
  label,
  accessibilityLabel,
  onPress,
}: {
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
}) => { useUiLanguage(); return (
  <Pressable
    onPress={onPress}
    accessibilityRole="button"
    accessibilityLabel={accessibilityLabel}
    hitSlop={10}
  >
    <View style={styles.textAction}>
      <Text style={styles.textActionLabel}>{label}</Text>
    </View>
  </Pressable>
); };

export default function NewTodoScreen() {
  const uiLanguage = useUiLanguage();
  const insets = useSafeAreaInsets();
  const finishCreation = useFinishCreation();
  const addTodo = useTodoStore((s) => s.addTodo);
  const { requestPermissions } = usePushNotifications();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<CreationMode>("task");
  const [title, setTitle] = useState("");
  const [iconIndex, setIconIndex] = useState(0);
  // False until the user taps an icon; until then title keywords may suggest one.
  const [iconExplicit, setIconExplicit] = useState(false);
  const [color, setColor] = useState<(typeof COLOR_OPTIONS)[number]>(COLOR_OPTIONS[2]);
  const [visibleIconCount, setVisibleIconCount] = useState(
    Math.min(INITIAL_VISIBLE_COUNT, ICON_OPTIONS.length),
  );
  const [visibleColorCount, setVisibleColorCount] = useState(
    Math.min(INITIAL_VISIBLE_COUNT, COLOR_OPTIONS.length),
  );
  const [repeat, setRepeat] = useState<RepeatOption>("daily");
  const remindersAllowed = useSettingsStore((s) => s.notifyReminders);
  const [wantsReminder, setReminderEnabled] = useState(true);
  const reminderEnabled = remindersAllowed && wantsReminder;
  const [reminderDate, setReminderDate] = useState(() => {
    // Next 08:00: today if it is still ahead, otherwise tomorrow.
    const next = new Date();
    next.setHours(8, 0, 0, 0);
    if (next <= new Date()) next.setDate(next.getDate() + 1);
    return next;
  });
  const [isPickerVisible, setIsPickerVisible] = useState(false);
  const [activePickerMode, setActivePickerMode] = useState<PickerMode>("date");
  const reduceMotion = useReducedMotion();

  const canSubmit = useMemo(() => title.trim().length > 0, [title]);
  const selectedIcon = ICON_OPTIONS[iconIndex];
  const selectedRepeatLabel = REPEAT_OPTIONS.find((item) => item.key === repeat)?.label ?? uiText("Her Gün");
  const resolvedIcon = useMemo(
    () =>
      resolveTodoIcon(
        title.trim(),
        selectedIcon.category,
        iconExplicit ? selectedIcon.icon : undefined,
      ),
    [title, selectedIcon.category, selectedIcon.icon, iconExplicit],
  );
  const hasKeywordMatch = resolvedIcon.source === "keyword";
  const PreviewIconComponent = resolvedIcon.Icon;
  const currentIconKey = hasKeywordMatch
    ? `kw-${resolvedIcon.category}-${resolvedIcon.color}`
    : `manual-${selectedIcon.icon}`;
  const currentMetaKey = `${mode}-${repeat}`;
  const currentColorKey = `${color}-${hasKeywordMatch ? resolvedIcon.color : "none"}`;
  const previewTitle = title.trim().length > 0 ? title.trim() : mode === "habit" ? uiText("Yeni Alışkanlığın") : uiText("Yeni Görevin");
  const formTitle = mode === "habit" ? uiText("Alışkanlık Adı") : uiText("Görev Adı");
  const formPlaceholder = mode === "habit" ? uiText("Alışkanlık adı") : uiText("Görev adı");
  const iconMotion = useSpringOnChange(currentIconKey, 6, 120, reduceMotion);
  const metaMotion = useSpringOnChange(currentMetaKey, 8, 100, reduceMotion);
  const colorMotion = useSpringOnChange(currentColorKey, 7, 110, reduceMotion);
  const reminderTimeLabel = useMemo(
    () =>
      reminderDate.toLocaleTimeString(appLocale(), {
        hour: "2-digit",
        minute: "2-digit",
      }),
    [reminderDate, uiLanguage],
  );
  const reminderDateLabel = useMemo(
    () =>
      reminderDate.toLocaleDateString(appLocale(), {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }),
    [reminderDate, uiLanguage],
  );
  const previewMeta = `${mode === "task" ? uiText("Tek Seferlik") : selectedRepeatLabel} • ${
    reminderTimeLabel
  }`;
  const previewTint = getPreviewColor(color);
  const visibleIconIndexes = useMemo(() => {
    return ICON_OPTIONS.slice(0, visibleIconCount).map((_, index) => index);
  }, [visibleIconCount]);
  const visibleColors = useMemo(() => {
    return COLOR_OPTIONS.slice(0, visibleColorCount);
  }, [visibleColorCount]);

  const mergeDateAndTime = (current: Date, selected: Date, pickerMode: PickerMode) => {
    const next = new Date(current);
    if (pickerMode === "date") {
      next.setFullYear(selected.getFullYear(), selected.getMonth(), selected.getDate());
      return next;
    }
    next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
    return next;
  };

  const openPicker = (pickerMode: PickerMode) => {
    setActivePickerMode(pickerMode);
    setIsPickerVisible(true);
  };

  const closePicker = () => {
    setIsPickerVisible(false);
  };

  const handlePickerChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === "android") {
      closePicker();
      if (event.type === "set" && selected) {
        setReminderDate((prev) => mergeDateAndTime(prev, selected, activePickerMode));
      }
      return;
    }
    if (selected) {
      setReminderDate((prev) => mergeDateAndTime(prev, selected, activePickerMode));
    }
  };

  const handleSave = async () => {
    // One save per screen: the ref blocks a second tap before React re-renders.
    if (!canSubmit || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const recurrence = mode === "task" ? "once" : repeat;
    const finalCategory = hasKeywordMatch ? resolvedIcon.category : selectedIcon.category;

    addTodo({
      title: title.trim(),
      category: finalCategory,
      priority: "medium",
      recurrence,
      manualIcon: iconExplicit ? selectedIcon.icon : undefined,
      color: getPreviewColor(color),
    });

    // A reminder in the past would fire immediately, so only future times are scheduled.
    if (reminderEnabled && reminderDate > new Date()) {
      try {
        const hasPermission = await requestPermissions();
        if (hasPermission) {
          await scheduleLocalNotification(
            title.trim(),
            mode === "habit" ? uiText("Alışkanlık zamanın geldi.") : uiText("Görev zamanın geldi."),
            reminderDate,
          );
        }
      } catch {
        // The task is saved either way; a missing reminder is not worth an error.
      }
    }

    haptic("success");
    finishCreation();
  };
  const reminderInPast = reminderEnabled && reminderDate <= new Date();
  const repeatDisabled = mode === "task";

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <FrameScreen
        title={mode === "habit" ? uiText("Yeni alışkanlık") : uiText("Yeni görev")}
        back
        bottomPadding={24}
      >
        {/* Live preview, the hero card */}
        <Paper style={styles.previewPaper}>
          <View style={styles.previewStage}>
            <Animated.View
              style={[
                styles.previewIconWrap,
                { backgroundColor: hasKeywordMatch ? `${resolvedIcon.color}20` : previewTint },
                {
                  opacity: Animated.multiply(
                    iconMotion.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 0.6, 1] }),
                    colorMotion.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.5, 0.85, 1] }),
                  ),
                  transform: [
                    {
                      scale: Animated.multiply(
                        iconMotion.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }),
                        colorMotion.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }),
                      ),
                    },
                    {
                      rotate: iconMotion.interpolate({
                        inputRange: [0, 0.5, 1],
                        outputRange: ["-12deg", "4deg", "0deg"],
                      }),
                    },
                  ],
                },
              ]}
            >
              {hasKeywordMatch ? (
                <PreviewIconComponent size={30} color={resolvedIcon.color} weight="duotone" />
              ) : (
                renderIcon(selectedIcon.icon, frame.ink, 30)
              )}
            </Animated.View>
            <View style={styles.previewChip}>
              <Bell size={13} color="white" weight={reminderEnabled ? "fill" : "regular"} />
              <Text style={styles.previewChipText}>
                {reminderEnabled ? uiText("Hatırlatma aktif") : uiText("Hatırlatma kapalı")}
              </Text>
            </View>
          </View>
          <Text numberOfLines={1} accessibilityRole="header" style={styles.previewTitle}>
            {previewTitle}
          </Text>
          <Animated.Text
            style={[
              styles.previewMeta,
              {
                opacity: metaMotion.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.7, 1] }),
                transform: [
                  {
                    translateY: metaMotion.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }),
                  },
                  {
                    scale: metaMotion.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }),
                  },
                ],
              },
            ]}
          >
            {previewMeta}
          </Animated.Text>
        </Paper>

        {/* Type + name */}
        <Paper>
          <SegmentedControl
            segments={MODE_SEGMENTS}
            activeKey={mode}
            onSelect={(key) => setMode(key as CreationMode)}
          />
          <Text style={styles.fieldLabel}>{formTitle}</Text>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={formPlaceholder}
            placeholderTextColor={frame.faint}
            style={styles.nameInput}
            accessibilityLabel={formTitle}
            returnKeyType="done"
            onSubmitEditing={() => void handleSave()}
            editable={!saving}
            maxLength={120}
          />
        </Paper>

        {/* Icon + colour */}
        <Paper>
          <View style={styles.groupHeader}>
            <Caption style={styles.groupCaption}>{uiText("İkon")}</Caption>
            {visibleIconCount < ICON_OPTIONS.length ? (
              <TextAction
                label={uiText("Tümünü Gör")}
                accessibilityLabel={uiText("Tüm ikonları gör")}
                onPress={() =>
                  setVisibleIconCount((prev) => Math.min(prev + LOAD_MORE_STEP, ICON_OPTIONS.length))
                }
              />
            ) : null}
          </View>
          <View style={styles.choiceRow}>
            {visibleIconIndexes.map((index) => {
              const item = ICON_OPTIONS[index];
              // A keyword suggestion overrides the untouched default, so don't mark that tile.
              const selected = index === iconIndex && (iconExplicit || !hasKeywordMatch);
              return (
                <BounceTouchable
                  key={`${item.label}-${item.icon}`}
                  style={[styles.choiceTile, selected && styles.choiceTileActive]}
                  onPress={() => {
                    setIconIndex(index);
                    setIconExplicit(true);
                  }}
                  accessibilityLabel={uiText("{{v1}} ikonu", [item.label])}
                  accessibilityState={{ selected }}
                >
                  {renderIcon(item.icon, selected ? "#FFFFFF" : frame.inkSoft, 20)}
                </BounceTouchable>
              );
            })}
          </View>

          <View style={[styles.groupHeader, styles.groupHeaderSpaced]}>
            <Caption style={styles.groupCaption}>{uiText("Renk")}</Caption>
            {visibleColorCount < COLOR_OPTIONS.length ? (
              <TextAction
                label={uiText("Tümünü Gör")}
                accessibilityLabel={uiText("Tüm renkleri gör")}
                onPress={() =>
                  setVisibleColorCount((prev) => Math.min(prev + LOAD_MORE_STEP, COLOR_OPTIONS.length))
                }
              />
            ) : null}
          </View>
          <View style={styles.choiceRow}>
            {visibleColors.map((item) => {
              const selected = color === item;
              return (
                <BounceTouchable
                  key={item}
                  style={[styles.choiceTile, selected && styles.colorTileActive]}
                  onPress={() => setColor(item)}
                  accessibilityState={{ selected }}
                  accessibilityLabel={item === "rainbow" ? uiText("Özel renk") : uiText("Renk {{v1}}", [item])}
                >
                  {item === "rainbow" ? (
                    <LinearGradient
                      colors={["#ff7a7a", "#ffd48c", "#8ecfb0", "#88b6f0", "#d4a9e5"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.colorDot}
                    />
                  ) : (
                    <View style={[styles.colorDot, { backgroundColor: item }]} />
                  )}
                </BounceTouchable>
              );
            })}
          </View>
        </Paper>

        {/* Schedule */}
        <Paper>
          <Caption>{uiText("Tekrar")}</Caption>
          <View
            style={repeatDisabled ? styles.disabled : null}
            pointerEvents={repeatDisabled ? "none" : "auto"}
            accessibilityState={{ disabled: repeatDisabled }}
            importantForAccessibility={repeatDisabled ? "no-hide-descendants" : "auto"}
            accessibilityElementsHidden={repeatDisabled}
          >
            <SegmentedControl
              segments={REPEAT_OPTIONS}
              activeKey={repeat}
              onSelect={(key) => setRepeat(key as RepeatOption)}
            />
          </View>
          {repeatDisabled ? (
            <Text style={styles.helperText}>{uiText("Tek seferlik görevlerde tekrar otomatik olarak kapalıdır.")}</Text>
          ) : null}

          <Caption style={styles.spacedCaption}>{uiText("Tarih ve Saat")}</Caption>
          <View style={styles.dateTimeRow}>
            <Pressable
              style={styles.flex}
              onPress={() => openPicker("date")}
              accessibilityRole="button"
              accessibilityLabel={uiText("Tarih seç, {{v1}}", [reminderDateLabel])}
            >
              <View style={styles.dateTimeField}>
                <View style={styles.dateTimeIcon}>
                  <CalendarBlank size={16} color={frame.inkSoft} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.dateTimeLabel}>{uiText("Tarih")}</Text>
                  <Text style={styles.dateTimeValue} numberOfLines={1}>
                    {reminderDateLabel}
                  </Text>
                </View>
              </View>
            </Pressable>
            <Pressable
              style={styles.timeField}
              onPress={() => openPicker("time")}
              accessibilityRole="button"
              accessibilityLabel={uiText("Saat seç, {{v1}}", [reminderTimeLabel])}
            >
              <View style={styles.dateTimeField}>
                <View style={styles.dateTimeIcon}>
                  <Clock size={16} color={frame.inkSoft} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.dateTimeLabel}>{uiText("Saat")}</Text>
                  <Text style={styles.dateTimeValue}>{reminderTimeLabel}</Text>
                </View>
              </View>
            </Pressable>
          </View>

          <Inset style={styles.reminderInset}>
            <Row
              icon={Bell}
              label={uiText("Hatırlatma")}
              detail={
                !remindersAllowed ? uiText("Ayarlar’da görev hatırlatmaları kapalı.") : !reminderEnabled
                  ? uiText("Hatırlatma şu an kapalı.")
                  : reminderInPast
                    ? uiText("Bu saat geçti. Bildirim için ileri bir saat seç.")
                    : uiText("Seçilen saate göre bildirim gönderilir.")
              }
              last
              trailing={
                <Switch
                  disabled={!remindersAllowed}
                  value={reminderEnabled}
                  onValueChange={setReminderEnabled}
                  trackColor={{ false: frame.inset, true: "#191A1C" }}
                  thumbColor="#FFFFFF"
                  ios_backgroundColor={frame.inset}
                  accessibilityLabel={uiText("Hatırlatma anahtarı")}
                />
              }
            />
          </Inset>
        </Paper>
      </FrameScreen>

      {/* Pinned save action, rides above the keyboard */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        <PillButton
          label={saving ? uiText("Kaydediliyor") : mode === "habit" ? uiText("Alışkanlığı kaydet") : uiText("Görevi kaydet")}
          onPress={() => void handleSave()}
          disabled={!canSubmit}
          loading={saving}
          style={styles.saveButton}
        />
      </View>

      {Platform.OS === "android" && isPickerVisible ? (
        <DateTimePicker
          locale={appLocale()}
          value={reminderDate}
          mode={activePickerMode}
          display="default"
          is24Hour
          onChange={handlePickerChange}
        />
      ) : null}

      <Modal
        visible={Platform.OS === "ios" && isPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={closePicker}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={closePicker}
            accessibilityRole="button"
            accessibilityLabel={uiText("Kapat")}
          />
          <View style={[styles.modalCard, { paddingBottom: Math.max(insets.bottom, 18) }]}>
            <View style={styles.modalHeader}>
              <Pressable
                onPress={closePicker}
                accessibilityRole="button"
                accessibilityLabel={uiText("İptal")}
                hitSlop={8}
              >
                <View style={styles.modalAction}>
                  <Text style={styles.modalActionText}>{uiText("İptal")}</Text>
                </View>
              </Pressable>
              <Text style={styles.modalTitle} accessibilityRole="header">
                {activePickerMode === "date" ? uiText("Tarih Seç") : uiText("Saat Seç")}
              </Text>
              <Pressable
                onPress={closePicker}
                accessibilityRole="button"
                accessibilityLabel={uiText("Tamam")}
                hitSlop={8}
              >
                <View style={[styles.modalAction, styles.modalActionPrimary]}>
                  <Text style={[styles.modalActionText, styles.modalActionTextPrimary]}>{uiText("Tamam")}</Text>
                </View>
              </Pressable>
            </View>
            <View style={styles.pickerWell}>
              <DateTimePicker
                locale={appLocale()}
                value={reminderDate}
                mode={activePickerMode}
                display="spinner"
                onChange={handlePickerChange}
                is24Hour
                themeVariant="light"
                textColor={frame.ink}
                style={styles.iosPicker}
              />
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },

  /* ── Preview ── */
  previewPaper: {
    paddingTop: 14,
    paddingBottom: 22,
    alignItems: "center",
  },
  previewStage: {
    width: "100%",
    alignItems: "center",
    paddingTop: 30,
    paddingBottom: 6,
  },
  previewIconWrap: {
    width: 76,
    height: 76,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: frame.line,
  },
  previewChip: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 13,
    paddingVertical: 5,
    paddingHorizontal: 11,
    backgroundColor: "#101216",
  },
  previewChipText: { color: "#F6F6F4", fontSize: 12, fontWeight: "600" },
  previewTitle: {
    marginTop: 12,
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    color: frame.ink,
    textAlign: "center",
    paddingHorizontal: 12,
  },
  previewMeta: {
    marginTop: 3,
    fontSize: 14,
    color: frame.muted,
    textAlign: "center",
  },

  /* ── Fields ── */
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: frame.muted,
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 4,
  },
  nameInput: {
    minHeight: 54,
    borderRadius: 20,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 16,
    color: frame.ink,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
    minHeight: 24,
  },
  groupHeaderSpaced: { marginTop: 16 },
  groupCaption: { marginBottom: 0 },
  spacedCaption: { marginTop: 18 },
  textAction: { paddingHorizontal: 4, minHeight: 24, justifyContent: "center" },
  textActionLabel: { fontSize: 13, fontWeight: "600", color: frame.muted },
  helperText: {
    marginTop: 8,
    marginLeft: 4,
    fontSize: 13,
    color: frame.muted,
  },
  disabled: { opacity: 0.45 },

  /* ── Icon / colour tiles ── */
  choiceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  choiceTile: {
    width: 52,
    height: 52,
    borderRadius: 18,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceTileActive: {
    backgroundColor: "#191A1C",
    borderColor: "#191A1C",
  },
  colorTileActive: {
    borderWidth: 2,
    borderColor: "#191A1C",
  },
  colorDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
  },

  /* ── Date / time ── */
  dateTimeRow: {
    flexDirection: "row",
    gap: 8,
  },
  timeField: { width: "38%" },
  dateTimeField: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: 20,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateTimeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  dateTimeLabel: { fontSize: 12, fontWeight: "600", color: frame.muted },
  dateTimeValue: {
    marginTop: 1,
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  reminderInset: { marginTop: 10 },

  /* ── Bottom bar ── */
  bottomBar: {
    backgroundColor: frame.canvas,
    paddingHorizontal: 12,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: frame.lineOnCanvas,
  },
  saveButton: { minHeight: 54 },

  /* ── iOS picker sheet ── */
  modalRoot: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(13, 15, 19, 0.55)",
  },
  modalCard: {
    marginHorizontal: 6,
    marginBottom: 6,
    borderRadius: frame.radiusPaper,
    backgroundColor: frame.paper,
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  modalAction: {
    minHeight: 44,
    minWidth: 76,
    paddingHorizontal: 16,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
  },
  modalActionPrimary: { backgroundColor: "#191A1C" },
  modalActionText: {
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
  },
  modalActionTextPrimary: { color: "#FFFFFF", fontWeight: "700" },
  modalTitle: {
    flex: 1,
    fontSize: 17,
    fontWeight: "600",
    letterSpacing: -0.3,
    color: frame.ink,
    textAlign: "center",
  },
  pickerWell: {
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    overflow: "hidden",
  },
  iosPicker: {
    width: "100%",
    alignSelf: "center",
  },
});
