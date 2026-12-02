import { Image, StyleSheet, View } from "react-native";
import MapView, { Marker } from "react-native-maps";
import { mapRegion, useDiscoverFrames, type FrameMapProps } from "./frames";

export function FrameMap({
  compact = false,
  selectedId,
  onSelect,
}: FrameMapProps) {
  const frames = useDiscoverFrames();
  return (
    <MapView
      style={StyleSheet.absoluteFill}
      initialRegion={{
        ...mapRegion,
        latitudeDelta: compact ? 0.0028 : mapRegion.latitudeDelta,
        longitudeDelta: compact ? 0.008 : mapRegion.longitudeDelta,
      }}
      userInterfaceStyle="dark"
      showsUserLocation={false}
      showsMyLocationButton={false}
      showsCompass={false}
      showsPointsOfInterests={false}
      pitchEnabled={false}
      rotateEnabled={false}
      scrollEnabled={!compact}
      zoomEnabled={!compact}
      toolbarEnabled={false}
      mapPadding={
        compact ? undefined : { top: 104, right: 0, bottom: 178, left: 0 }
      }
    >
      {frames.map((f) => (
        <Marker
          key={f.id}
          identifier={f.id}
          title={f.name + " adlı kişinin karesi"}
          coordinate={{ latitude: f.latitude, longitude: f.longitude }}
          accessibilityLabel={f.name + " adlı kişinin karesi"}
          onPress={() => onSelect?.(f.id)}
          anchor={{ x: 0.5, y: 1 }}
        >
          <View
            style={[s.pin, compact && s.small, selectedId === f.id && s.active]}
          >
            <Image source={{ uri: f.image }} style={s.art} />
          </View>
        </Marker>
      ))}
    </MapView>
  );
}
const s = StyleSheet.create({
  pin: {
    width: 48,
    height: 43,
    borderWidth: 3,
    borderColor: "#C6F36B",
    borderRadius: 13,
    backgroundColor: "white",
    overflow: "hidden",
  },
  small: { width: 28, height: 25, borderRadius: 7, borderWidth: 2 },
  active: { borderColor: "#FFFFFF" },
  art: { width: "100%", height: "100%" },
});
