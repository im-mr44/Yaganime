import { useEffect, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar, Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { loadBridgeUrl } from "../src/bridge/settings";
import { colors } from "../src/theme/tokens";

export default function RootLayout() {
  const [settingsError, setSettingsError] = useState<string | null>(null);

  useEffect(() => {
    loadBridgeUrl().catch((error: unknown) => {
      setSettingsError(
        error instanceof Error ? error.message : "Could not load the saved Bridge URL"
      );
    });
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <Stack
        screenOptions={{
          animation: "fade",
          contentStyle: { backgroundColor: colors.bg },
          headerShown: false,
        }}
      />
      {settingsError ? (
        <Text accessibilityRole="alert" style={{ backgroundColor: colors.accent, color: colors.text, padding: 10 }}>
          Bridge settings could not be loaded: {settingsError}
        </Text>
      ) : null}
    </SafeAreaProvider>
  );
}
