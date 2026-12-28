import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { loadResolutionMode } from "../../src/bridge/settings";
import type { StreamSource } from "../../src/modules/baseModule";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { mockCatalog } from "../../src/catalog/mockCatalog";
import { getBridgeUrl, moduleRegistry, MOCK_MODULE_ID } from "../../src/modules/init";
import type { ResolutionMode } from "../../src/resolvers/resolveStream";
import { resolveStream } from "../../src/resolvers/resolveStream";
import { colors } from "../../src/theme/tokens";

export default function WatchScreen() {
  const { episodeId, moduleId } = useLocalSearchParams<{
    episodeId: string;
    moduleId?: string;
  }>();
  const episode = mockCatalog.flatMap((title) => title.episodes).find((item) => item.id === episodeId);
  const scraperModule = moduleRegistry.get(moduleId ?? MOCK_MODULE_ID);
  const [streams, setStreams] = useState<StreamSource[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [resolveError, setResolveError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [resolutionMode, setResolutionMode] = useState<ResolutionMode | null>(null);
  const player = useVideoPlayer(null, (videoPlayer) => {
    videoPlayer.loop = false;
  });

  const selectedStream = streams[selectedIndex];
  const resolve = useCallback(async () => {
    if (!resolutionMode) return;
    if (!episode) {
      setResolveError("Episode not found in the mock catalog.");
      return;
    }
    setLoading(true);
    setResolveError(null);
    setPlaybackError(null);
    setStreams([]);
    setSelectedIndex(0);
    try {
      const result = await resolveStream(episode.targetUrl, {
        mode: resolutionMode,
        bridgeUrl: getBridgeUrl(),
        bridgeEnabled: scraperModule?.enabled ?? false,
      });
      if (!result.length) {
        setResolveError("The selected resolution mode returned no streams.");
      } else {
        setStreams(result);
      }
    } catch (error) {
      setResolveError(error instanceof Error ? error.message : "Stream resolution failed.");
    } finally {
      setLoading(false);
    }
  }, [episode, resolutionMode, scraperModule, retry]);

  useEffect(() => {
    loadResolutionMode()
      .then(setResolutionMode)
      .catch((error: unknown) => {
        setResolveError(error instanceof Error ? error.message : "Could not load resolution mode.");
      });
  }, []);

  useEffect(() => {
    void resolve();
  }, [resolve]);

  useEffect(() => {
    if (!selectedStream) return;
    setPlaybackError(null);
    player.replace({
      uri: selectedStream.url,
      headers: selectedStream.headers,
    });
    player.play();
  }, [player, selectedStream]);

  useEffect(() => {
    const subscription = player.addListener("statusChange", (event) => {
      if (event.status === "error") {
        setPlaybackError(event.error?.message ?? "The direct stream could not be played.");
      }
    });
    return () => subscription.remove();
  }, [player]);

  const streamLabels = useMemo(
    () =>
      streams.map(
        (stream, index) => stream.quality ?? stream.label ?? `Source ${index + 1}`
      ),
    [streams]
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader showBack title="Watch" />
      <Text style={styles.notice}>
        Direct playback only. The included resolver and media URL are mock placeholders.
      </Text>
      {selectedStream ? (
        <VideoView
          fullscreenOptions={{ enable: true }}
          contentFit="contain"
          nativeControls
          player={player}
          style={styles.video}
        />
      ) : (
        <View style={styles.videoPlaceholder}>
          <Text style={styles.videoPlaceholderText}>
            {loading ? "Resolving a placeholder stream…" : "No stream selected"}
          </Text>
        </View>
      )}
      {streams.length > 1 ? (
        <View style={styles.qualities}>
          {streamLabels.map((label, index) => (
            <Pressable
              accessibilityRole="button"
              key={`${label}-${index}`}
              onPress={() => setSelectedIndex(index)}
              style={[styles.quality, selectedIndex === index && styles.qualitySelected]}
            >
              <Text style={styles.qualityText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {loading ? <Text style={styles.status}>Resolving through the local Bridge…</Text> : null}
      {resolveError ? (
        <OledCard>
          <Text accessibilityRole="alert" style={styles.error}>{resolveError}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}>
            <Text style={styles.action}>Retry resolution</Text>
          </Pressable>
        </OledCard>
      ) : null}
      {playbackError ? (
        <OledCard>
          <Text accessibilityRole="alert" style={styles.error}>{playbackError}</Text>
          <Pressable accessibilityRole="button" onPress={() => setRetry((value) => value + 1)}>
            <Text style={styles.action}>Resolve again</Text>
          </Pressable>
        </OledCard>
      ) : null}
      <Link href="/settings" style={styles.action}>Bridge settings</Link>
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
  notice: {
    color: colors.textMuted,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 14,
  },
  video: {
    aspectRatio: 16 / 9,
    backgroundColor: colors.surfaceElevated,
    borderRadius: 14,
    overflow: "hidden",
    width: "100%",
  },
  videoPlaceholder: {
    alignItems: "center",
    aspectRatio: 16 / 9,
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    justifyContent: "center",
    width: "100%",
  },
  videoPlaceholderText: {
    color: colors.textMuted,
  },
  qualities: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  quality: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  qualitySelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  qualityText: {
    color: colors.text,
    fontSize: 13,
  },
  status: {
    color: colors.textMuted,
    marginTop: 16,
  },
  error: {
    color: colors.text,
    lineHeight: 21,
  },
  action: {
    color: colors.accent,
    fontWeight: "700",
    marginTop: 12,
  },
});
