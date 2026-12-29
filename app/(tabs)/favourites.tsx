import { useEffect, useState } from "react";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import {
  libraryStore,
  selectFavourites,
} from "../../src/state/libraryStore";
import type { MediaItem } from "../../src/types/media";
import { colors } from "../../src/theme/tokens";

export default function FavouritesScreen() {
  const [favourites, setFavourites] = useState<MediaItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const sync = () => setFavourites(selectFavourites(libraryStore.getState()));
    const unsubscribe = libraryStore.subscribe(sync);
    libraryStore.hydrate()
      .then(sync)
      .catch((loadError: unknown) => {
        setError(loadError instanceof Error ? loadError.message : "Could not load favourites");
      });
    return unsubscribe;
  }, []);

  const remove = async (item: MediaItem) => {
    setError(null);
    try {
      await libraryStore.toggleFavourite(item);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not update favourite");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader title="Favourites" />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {favourites.length === 0 ? (
        <Text style={styles.empty}>Your saved titles will appear here.</Text>
      ) : null}
      {favourites.map((item) => (
        <OledCard key={`${item.moduleId}:${item.id}`}>
          <Text style={styles.badges}>{item.badges?.join(" · ") ?? item.sourceKind}</Text>
          <Text style={styles.title}>{item.title}</Text>
          <Link
            href={{
              pathname: "/title/[id]",
              params: { id: item.id, moduleId: item.moduleId },
            }}
            style={styles.link}
          >
            View title
          </Link>
          <Pressable accessibilityRole="button" onPress={() => void remove(item)}>
            <Text style={styles.remove}>Remove from favourites</Text>
          </Pressable>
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
  empty: {
    color: colors.textMuted,
    fontSize: 15,
    marginTop: 16,
  },
  error: {
    color: colors.accent,
    marginBottom: 12,
  },
  badges: {
    color: colors.textMuted,
    fontSize: 11,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginTop: 6,
  },
  link: {
    color: colors.accent,
    fontWeight: "600",
    marginTop: 10,
  },
  remove: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 14,
  },
});
