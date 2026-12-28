import { useEffect, useState } from "react";
import { Link, router, useLocalSearchParams } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { catalogService, type CatalogDetails } from "../../src/services/catalogService";
import { libraryStore } from "../../src/state/libraryStore";
import type { MediaItem } from "../../src/types/media";
import { colors } from "../../src/theme/tokens";

export default function TitleScreen() {
  const { id, moduleId } = useLocalSearchParams<{ id: string; moduleId?: string }>();
  const [details, setDetails] = useState<CatalogDetails | null>(null);
  const [isFavourite, setIsFavourite] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [launchingEpisodeId, setLaunchingEpisodeId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    catalogService.getItemDetails(id, { signal: controller.signal })
      .then(setDetails)
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load title");
        }
      });
    void libraryStore.hydrate()
      .then(() => {
        setIsFavourite(
          libraryStore.getState().favourites.some(
            (item) =>
              item.id === id && (!moduleId || item.moduleId === moduleId)
          )
        );
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load favourites");
        }
      });
    return () => controller.abort();
  }, [id, moduleId]);

  const toggleFavourite = async () => {
    if (!details) return;
    try {
      const saved = await libraryStore.toggleFavourite(details);
      setIsFavourite(saved);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not update favourite");
    }
  };

  const playEpisode = async (episode: MediaItem) => {
    setError(null);
    setLaunchingEpisodeId(episode.id);
    try {
      const prepared = await catalogService.resolvePlaybackTarget(episode);
      if (prepared.streams.length === 0) {
        throw new Error("The selected resolution mode returned no streams.");
      }
      router.push({
        pathname: "/watch/[episodeId]",
        params: {
          episodeId: episode.episodeId ?? episode.id,
          moduleId: episode.moduleId,
        },
      });
    } catch (playError) {
      setError(playError instanceof Error ? playError.message : "Could not resolve playback");
    } finally {
      setLaunchingEpisodeId(null);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader showBack title={details?.title ?? "Title"} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!details && !error ? <Text style={styles.description}>Loading title…</Text> : null}
      {details ? (
        <>
          <Text style={styles.label}>{details.badges?.join(" · ") ?? details.sourceKind}</Text>
          <Text style={styles.description}>{details.description}</Text>
          <Pressable accessibilityRole="button" onPress={() => void toggleFavourite()}>
            <Text style={styles.link}>
              {isFavourite ? "Remove from favourites" : "Add to favourites"}
            </Text>
          </Pressable>
          <Text style={styles.section}>Episodes</Text>
          {details.episodes.length === 0 ? (
            <Text style={styles.description}>No episodes are available.</Text>
          ) : null}
          {details.episodes.map((episode) => (
            <OledCard key={`${episode.moduleId}:${episode.id}`}>
              <Text style={styles.episode}>{episode.title}</Text>
              <Pressable
                accessibilityRole="button"
                disabled={launchingEpisodeId !== null}
                onPress={() => void playEpisode(episode)}
              >
                <Text style={styles.link}>
                  {launchingEpisodeId === episode.id ? "Resolving…" : "Play"}
                </Text>
              </Pressable>
            </OledCard>
          ))}
        </>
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
    color: colors.accent,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
  },
  description: {
    color: colors.textMuted,
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
  },
  section: {
    color: colors.text,
    fontSize: 19,
    fontWeight: "700",
    marginBottom: 12,
    marginTop: 28,
  },
  episode: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  link: {
    color: colors.accent,
    fontWeight: "600",
    marginTop: 8,
  },
  error: {
    color: colors.accent,
  },
});
