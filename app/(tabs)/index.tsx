import { useCallback, useEffect, useState } from "react";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { HomeFeed } from "../../src/services/catalogService";
import { catalogService } from "../../src/services/catalogService";
import type { MediaItem } from "../../src/types/media";
import { libraryStore } from "../../src/state/libraryStore";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { colors } from "../../src/theme/tokens";

export default function HomeScreen() {
  const [feed, setFeed] = useState<HomeFeed | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    try {
      const nextFeed = await catalogService.fetchHomeFeed({ signal });
      setFeed(nextFeed);
      setError(null);
    } catch (loadError) {
      if (signal?.aborted) return;
      setError(loadError instanceof Error ? loadError.message : "Could not load catalog");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    return () => controller.abort();
  }, [refresh]);

  const switchModule = async (item: MediaItem) => {
    try {
      await libraryStore.switchModuleForItem(item);
      await refresh();
    } catch (switchError) {
      setError(switchError instanceof Error ? switchError.message : "Could not switch module");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Yaga" />
      <Text style={styles.eyebrow}>LOCAL-FIRST · MOCK CATALOG</Text>
      <Text style={styles.intro}>
        A private, on-device catalog with direct playback from returned stream URLs.
      </Text>
      <View style={styles.links}>
        <Link href="/search" style={styles.link}>Search</Link>
        <Link href="/settings" style={styles.link}>Settings</Link>
      </View>
      <Text style={styles.section}>Continue Watching</Text>
      {feed?.continueWatching.map((item) => (
        <OledCard key={`${item.moduleId}:${item.id}`}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.description}>
            {Math.floor(item.progressSec)}s watched
            {item.requiresModuleSwitch ? " · another module" : ""}
          </Text>
          {item.requiresModuleSwitch ? (
            <Pressable onPress={() => void switchModule(item)}>
              <Text style={styles.link}>Switch module and continue</Text>
            </Pressable>
          ) : (
            <Link
              href={{
                pathname: "/watch/[episodeId]",
                params: { episodeId: item.episodeId ?? item.id },
              }}
              style={styles.link}
            >
              Continue
            </Link>
          )}
        </OledCard>
      ))}
      <Text style={styles.section}>Home</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!feed && !error ? <Text style={styles.description}>Loading catalog…</Text> : null}
      {feed?.items.length === 0 ? (
        <Text style={styles.description}>No titles are available in this catalog yet.</Text>
      ) : null}
      {feed?.items.map((item) => (
        <OledCard key={`${item.moduleId}:${item.id}`}>
          <Text style={styles.mock}>{item.badges?.join(" · ") ?? item.sourceKind}</Text>
          <Text style={styles.title}>{item.title}</Text>
          <Link
            href={{
              pathname: "/title/[id]",
              params: { id: item.id, moduleId: item.moduleId },
            }}
            style={styles.link}
          >
            View details
          </Link>
        </OledCard>
      ))}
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
  eyebrow: {
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.4,
  },
  intro: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 23,
    marginBottom: 18,
    marginTop: 8,
  },
  links: {
    flexDirection: "row",
    gap: 18,
    marginBottom: 18,
  },
  link: {
    color: colors.accent,
    fontSize: 15,
    fontWeight: "600",
    marginTop: 12,
  },
  section: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 12,
    marginTop: 14,
  },
  mock: {
    color: colors.accent,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },
  title: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "700",
    marginTop: 8,
  },
  description: {
    color: colors.textMuted,
    fontSize: 14,
    lineHeight: 21,
    marginTop: 8,
  },
  error: {
    color: colors.accent,
    marginBottom: 12,
  },
});
