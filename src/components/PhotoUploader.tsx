import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Text, TouchableOpacity } from "react-native";
export const PhotoUploader = ({ onPress }: { onPress: () => void }) => { useUiLanguage(); return <TouchableOpacity onPress={onPress} className="items-center justify-center rounded-full bg-zinc-100 p-12"><Text className="text-zinc-500">{uiText("Fotograf sec")}</Text></TouchableOpacity>; };
