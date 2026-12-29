import { useCallback, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { SplashGate } from "../src/components/SplashGate";
import { colors } from "../src/theme/tokens";

export const unstable_settings = {
  anchor: "(tabs)",
};

export default function RootLayout() {
  const [booting, setBooting] = useState(true);
  const finishBoot = useCallback(() => setBooting(false), []);

  return (
    <SafeAreaProvider>
      <View style={{ backgroundColor: colors.bg, flex: 1 }}>
        <StatusBar barStyle="light-content" />
        <Stack
          screenOptions={{
            animation: "fade",
            contentStyle: { backgroundColor: colors.bg },
            headerShown: false,
          }}
        />
        {booting ? <SplashGate onComplete={finishBoot} /> : null}
      </View>
    </SafeAreaProvider>
  );
}
