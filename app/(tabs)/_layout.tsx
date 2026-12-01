import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useContext, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSharedValue } from "react-native-reanimated";
import { CustomTabBar } from "@/src/components/CustomTabBar";
import { ExpandingMap, HomeMapScroll } from "@/src/discovery/ExpandingMap";

function MapAndTabBar(props: BottomTabBarProps) {
  const route = props.state.routes[props.state.index].name;
  const scrollY = useContext(HomeMapScroll);
  const [height, setHeight] = useState(0);

  return (
    <>
      {(route === "home" || route === "explore") && (
        <View
          pointerEvents="box-none"
          onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
          style={StyleSheet.absoluteFill}
        >
          {scrollY && height > 0 && (
            <ExpandingMap
              expanded={route === "explore"}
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
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen
          name="home"
          options={{ title: "Ana Sayfa", animation: "fade" }}
        />
        <Tabs.Screen
          name="explore"
          options={{
            title: "Keşfet",
            animation: "fade",
            sceneStyle: { backgroundColor: "transparent" },
          }}
        />
        <Tabs.Screen name="calendar" options={{ title: "Takvim" }} />
        <Tabs.Screen name="profile" options={{ title: "Profil" }} />
      </Tabs>
    </HomeMapScroll.Provider>
  );
}
