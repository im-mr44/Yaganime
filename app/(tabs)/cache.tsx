import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { loadBridgeUrl, loadResolutionMode } from "../../src/bridge/settings";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import {
  clearResolverCache,
  getResolverCacheEntries,
  subscribeResolverCache,
  type ResolverCacheEntry,
} from "../../src/state/resolverCache";
import type { ResolutionMode } from "../../src/resolvers/resolveStream";
import { colors } from "../../src/theme/tokens";

const BRIDGE_PROBE_TIMEOUT_MS = 1500;

export default function CacheScreen() {
  const [mode, setMode] = useState<ResolutionMode | null>(null);
  const [bridgeReachable, setBridgeReachable] = useState<boolean | null>(null);
  const [entries, setEntries] = useState<ResolverCacheEntry[]>([]);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    setEntries(getResolverCacheEntries());
    setChecking(true);
    setError(null);
    try {
      const [resolutionMode, bridgeUrl] = await Promise.all([
        loadResolutionMode(),
        loadBridgeUrl(),
      ]);
      if (signal?.aborted) return;
      setMode(resolutionMode);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), BRIDGE_PROBE_TIMEOUT_MS);
      const cancelProbe = () => controller.abort();
      signal?.addEventListener("abort", cancelProbe, { once: true });
      try {
        const response = await fetch(`${bridgeUrl.replace(/\/$/, "")}/resolve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: "https://example.invalid/yaga-health-check" }),
          signal: controller.signal,
        });
        if (!signal?.aborted) setBridgeReachable(response.ok);
      } catch {
        if (!signal?.aborted) setBridgeReachable(false);
      } finally {
        clearTimeout(timeout);
        signal?.removeEventListener("abort", cancelProbe);
      }
    } catch (loadError) {
      if (!signal?.aborted) {
        setError(loadError instanceof Error ? loadError.message : "Could not load resolver status");
      }
    } finally {
      if (!signal?.aborted) setChecking(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const unsubscribe = subscribeResolverCache(() => {
      setEntries(getResolverCacheEntries());
    });
    void refresh(controller.signal);
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [refresh]);

  const clearCache = () => {
    clearResolverCache();
    setEntries([]);
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Cache" />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <OledCard>
        <Text style={styles.label}>Active resolution mode</Text>
        <Text style={styles.value}>{mode ?? "Loading…"}</Text>
        <View style={styles.statusRow}>
          <View
            style={[
              styles.statusDot,
              bridgeReachable === true && styles.reachable,
              bridgeReachable === false && styles.unreachable,
            ]}
          />
          <Text style={styles.value}>
            Bridge: {checking ? "Checking…" : bridgeReachable ? "Reachable" : "Unreachable"}
          </Text>
        </View>
        <Text style={styles.label}>Cached resolver entries</Text>
        <Text style={styles.count}>{entries.length}</Text>
        <Pressable
          accessibilityRole="button"
          disabled={entries.length === 0}
          onPress={clearCache}
          style={[styles.button, entries.length === 0 && styles.disabled]}
        >
          <Text style={styles.buttonText}>Clear resolver cache</Text>
        </Pressable>
      </OledCard>
      {entries.map((entry) => (
        <OledCard key={entry.key}>
          <Text style={styles.value}>{entry.mode}</Text>
          <Text numberOfLines={1} style={styles.label}>{entry.targetUrl}</Text>
          <Text style={styles.label}>{entry.streams.length} stream(s)</Text>
        </OledCard>
      ))}
      {!checking && entries.length === 0 ? (
        <Text style={styles.empty}>No resolver entries are cached on this device.</Text>
      ) : null}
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
  label: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 10,
  },
  value: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "600",
    marginTop: 6,
  },
  statusRow: {
    alignItems: "center",
    flexDirection: "row",
    marginVertical: 8,
  },
  statusDot: {
    backgroundColor: colors.textMuted,
    borderRadius: 5,
    height: 10,
    marginRight: 8,
    width: 10,
  },
  reachable: {
    backgroundColor: "#77D49A",
  },
  unreachable: {
    backgroundColor: colors.accent,
  },
  count: {
    color: colors.text,
    fontSize: 30,
    fontWeight: "700",
    marginTop: 4,
  },
  button: {
    alignItems: "center",
    backgroundColor: colors.accent,
    borderRadius: 10,
    marginTop: 18,
    padding: 12,
  },
  disabled: {
    opacity: 0.45,
  },
  buttonText: {
    color: colors.text,
    fontWeight: "700",
  },
  empty: {
    color: colors.textMuted,
    marginTop: 14,
  },
  error: {
    color: colors.accent,
    marginBottom: 12,
  },
});
