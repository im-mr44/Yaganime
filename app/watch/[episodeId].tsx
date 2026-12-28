import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocalSearchParams } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import type { StreamSource } from "../../src/modules/baseModule";
import type { CatalogDetails } from "../../src/services/catalogService";
import { catalogService } from "../../src/services/catalogService";
import { libraryStore } from "../../src/state/libraryStore";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { colors } from "../../src/theme/tokens";

export default function WatchScreen() {
  const { episodeId } = useLocalSearchParams<{ episodeId: string }>();
  const [item, setItem] = useState<CatalogDetails | null>(null);
  const [streams, setStreams] = useState<StreamSource[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const lastProgressSavedAt = useRef(0);
  const player = useVideoPlayer(null, (videoPlayer) => {
    videoPlayer.loop = false;
    videoPlayer.timeUpdateEventInterval = 10;
  });

  const resolve = useCallback(async (signal?: AbortSignal) => {
    lastProgressSavedAt.current = 0;
    setLoading(true);
    setError(null);
    setPlaybackError(null);
    setStreams([]);
    setSelectedIndex(0);
    try {
      await libraryStore.hydrate();
      const details = await catalogService.getItemDetails(episodeId, { signal });
      if (!details) throw new Error("Episode not found in the selected catalog.");
      const result =
        catalogService.consumePreparedPlaybackTarget(details) ??
        await catalogService.resolvePlaybackTarget(details, { signal });
      if (result.streams.length === 0) {
        throw new Error("The selected resolution mode returned no streams.");
      }
      setItem(details);
      setStreams(result.streams);
    } catch (resolveError) {
      if (!signal?.aborted) {
        setError(resolveError instanceof Error ? resolveError.message : "Stream resolution failed.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [episodeId, retry]);

  useEffect(() => {
    const controller = new AbortController();
    void resolve(controller.signal);
    return () => controller.abort();
  }, [resolve]);

  const selectedStream = streams[selectedIndex];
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
    const statusSubscription = player.addListener("statusChange", (event) => {
      if (event.status === "error") {
        setPlaybackError(event.error?.message ?? "The direct stream could not be played.");
      }
    });
    const progressSubscription = player.addListener("timeUpdate", (event) => {
      if (!item || event.currentTime - lastProgressSavedAt.current < 15) return;
      lastProgressSavedAt.current = event.currentTime;
      void libraryStore.upsertProgress(item, event.currentTime).catch((saveError: unknown) => {
        setError(saveError instanceof Error ? saveError.message : "Could not save playback progress.");
      });
    });
    return () => {
      statusSubscription.remove();
      progressSubscription.remove();
    };
  }, [item, player]);

  const streamLabels = useMemo(
    () =>
      streams.map(
        (stream, index) => stream.quality ?? stream.label ?? `Source ${index + 1}`
      ),
    [streams]
  );

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader showBack title={item?.title ?? "Watch"} />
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
      {loading ? <Text style={styles.status}>Resolving playback target…</Text> : null}
      {error ? (
        <OledCard>
          <Text accessibilityRole="alert" style={styles.error}>{error}</Text>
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
