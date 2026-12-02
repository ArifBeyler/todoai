import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useContext, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { CustomTabBar } from "@/src/components/CustomTabBar";
import { ExpandingMap, HomeMapScroll } from "@/src/discovery/ExpandingMap";
import { frame } from "@/src/ui/frame";

// The map lives here, above the tab scenes, so it can grow out of the home
// preview and keep one camera between the two. Keşfet is now its own feed.
function MapAndTabBar(props: BottomTabBarProps) {
  const current = props.state.routes[props.state.index];
  const scrollY = useContext(HomeMapScroll);
  const [height, setHeight] = useState(0);
  const focus = (current.params as { focus?: string } | undefined)?.focus;

  return (
    <>
      {current.name === "map" && (
        <View
          pointerEvents="box-none"
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={StyleSheet.absoluteFill}
        >
          {scrollY && height > 0 && (
            <ExpandingMap
              expanded
              focus={focus}
              close={() => props.navigation.navigate("home")}
              top={props.insets.top + 8}
              height={height}
              scrollY={scrollY}
            />
          )}
        </View>
      )}
      <CustomTabBar {...props} />
    </>
  );
}

export default function TabsLayout() {
  const scrollY = useSharedValue(0);
  return (
    <HomeMapScroll.Provider value={scrollY}>
      <Tabs
        initialRouteName="home"
        tabBar={(props) => <MapAndTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          // Cross-fade between tabs; the canvas colour behind avoids white flashes.
          animation: "fade",
          sceneStyle: { backgroundColor: frame.canvas },
        }}
      >
        <Tabs.Screen name="home" options={{ title: "Bugün" }} />
        {/* Navbar order: Bugün · Harita · Mesajlar · Keşfet */}
        <Tabs.Screen
          name="map"
          options={{ title: "Harita", sceneStyle: { backgroundColor: "transparent" } }}
        />
        <Tabs.Screen name="messages" options={{ title: "Mesajlar" }} />
        <Tabs.Screen name="explore" options={{ title: "Keşfet" }} />
        <Tabs.Screen name="profile" options={{ title: "Profil" }} />
      </Tabs>
    </HomeMapScroll.Provider>
  );
}
