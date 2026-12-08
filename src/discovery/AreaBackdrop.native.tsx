import MapView from "react-native-maps";
import { StyleSheet } from "react-native";
import type { NearArea } from "@/src/location/nearby";

export function AreaBackdrop({ area }: { area: NearArea }) {
  return (
    <MapView
      pointerEvents="none"
      accessible={false}
      style={StyleSheet.absoluteFill}
      key={area.latitude + "," + area.longitude}
      initialRegion={{
        latitude: area.latitude,
        longitude: area.longitude,
        latitudeDelta: 0.035,
        longitudeDelta: 0.035,
      }}
      scrollEnabled={false}
      zoomEnabled={false}
      pitchEnabled={false}
      rotateEnabled={false}
      toolbarEnabled={false}
      showsUserLocation={false}
      showsMyLocationButton={false}
    />
  );
}
