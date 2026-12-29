import { useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import {
  DEFAULT_RESOLUTION_MODE,
  loadBridgeUrl,
  loadResolutionMode,
  saveBridgeUrl,
  saveResolutionMode,
} from "../../src/bridge/settings";
import { ModuleToggleRow } from "../../src/components/ModuleToggleRow";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { getBridgeUrl, MOCK_MODULE_ID, moduleRegistry } from "../../src/modules/init";
import type { ResolutionMode } from "../../src/resolvers/resolveStream";
import { colors } from "../../src/theme/tokens";

const resolutionOptions: {
  mode: ResolutionMode;
  label: string;
  description: string;
}[] = [
  {
    mode: "direct-first",
    label: "Direct first (with Bridge fallback)",
    description: "Try direct playback on-device, then fall back to the local Bridge.",
  },
  {
    mode: "direct-only",
    label: "Direct only",
    description: "Use direct on-device resolution without contacting the Bridge.",
  },
  {
    mode: "bridge-only",
    label: "Bridge only",
    description: "Resolve streams using the configured local Bridge.",
  },
];

export default function SettingsScreen() {
  const module = moduleRegistry.get(MOCK_MODULE_ID);
  const [bridgeUrl, setBridgeUrlInput] = useState(getBridgeUrl());
  const [moduleEnabled, setModuleEnabled] = useState(module?.enabled ?? false);
  const [resolutionMode, setResolutionMode] = useState<ResolutionMode>(
    DEFAULT_RESOLUTION_MODE
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadBridgeUrl()
      .then(setBridgeUrlInput)
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load Bridge URL");
      });
    loadResolutionMode()
      .then(setResolutionMode)
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load resolution mode");
      });
  }, []);

  const save = async () => {
    setMessage(null);
    setError(null);
    try {
      const saved = await saveBridgeUrl(bridgeUrl);
      setBridgeUrlInput(saved);
      setMessage("Bridge URL saved on this device.");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save Bridge URL");
    }
  };

  const toggleModule = (enabled: boolean) => {
    if (module) module.enabled = enabled;
    setModuleEnabled(enabled);
  };

  const selectResolutionMode = async (mode: ResolutionMode) => {
    setError(null);
    try {
      await saveResolutionMode(mode);
      setResolutionMode(mode);
      setMessage("Resolution mode saved on this device.");
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save resolution mode"
      );
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Settings" />
      <Text style={styles.section}>Local Bridge</Text>
      <OledCard>
        <Text style={styles.label}>Bridge URL</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          onChangeText={setBridgeUrlInput}
          placeholder="http://127.0.0.1:3000"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
          value={bridgeUrl}
        />
        <Pressable accessibilityRole="button" onPress={() => void save()} style={styles.button}>
          <Text style={styles.buttonText}>Save Bridge URL</Text>
        </Pressable>
        {message ? <Text style={styles.success}>{message}</Text> : null}
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      </OledCard>
      <Text style={styles.section}>Resolution mode</Text>
      {resolutionOptions.map((option) => (
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: resolutionMode === option.mode }}
          key={option.mode}
          onPress={() => void selectResolutionMode(option.mode)}
          style={[
            styles.modeOption,
            resolutionMode === option.mode && styles.modeOptionSelected,
          ]}
        >
          <Text style={styles.modeTitle}>{option.label}</Text>
          <Text style={styles.modeDescription}>{option.description}</Text>
        </Pressable>
      ))}
      <Text style={styles.section}>Modules</Text>
      {module ? (
        <ModuleToggleRow enabled={moduleEnabled} module={module} onChange={toggleModule} />
      ) : (
        <Text style={styles.error}>No modules are registered.</Text>
      )}
      <Text style={styles.note}>
        The catalog and resolver are explicit placeholders. The Bridge binds to loopback only;
        there is no LAN pairing, tunnel, proxy, or video-byte relay.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    backgroundColor: colors.bg,
    flexGrow: 1,
    padding: 20,
    paddingTop: 28,
  },
  section: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
    marginTop: 8,
  },
  label: {
    color: colors.textMuted,
    fontSize: 13,
    marginBottom: 8,
  },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.border,
    borderRadius: 10,
    borderWidth: 1,
    color: colors.text,
    padding: 12,
  },
  button: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: 10,
    marginTop: 12,
    padding: 12,
  },
  buttonText: {
    color: colors.text,
    fontWeight: "700",
  },
  success: {
    color: "#77D49A",
    marginTop: 10,
  },
  error: {
    color: colors.accent,
    marginTop: 10,
  },
  modeOption: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
  },
  modeOptionSelected: {
    borderColor: colors.accent,
  },
  modeTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  modeDescription: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 4,
  },
  note: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
  },
});
