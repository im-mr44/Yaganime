import { Link, useLocalSearchParams } from "expo-router";
import { ScrollView, StyleSheet, Text } from "react-native";
import { OledCard } from "../../src/components/OledCard";
import { ScreenHeader } from "../../src/components/ScreenHeader";
import { mockCatalog } from "../../src/catalog/mockCatalog";
import { colors } from "../../src/theme/tokens";
import { MOCK_MODULE_ID } from "../../src/modules/init";

export default function TitleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const title = mockCatalog.find((item) => item.id === id);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <ScreenHeader showBack title={title?.title ?? "Title"} />
      {title ? (
        <>
          <Text style={styles.label}>MOCK / PLACEHOLDER TITLE</Text>
          <Text style={styles.description}>{title.description}</Text>
          <Text style={styles.section}>Episodes</Text>
          {title.episodes.map((episode) => (
            <OledCard key={episode.id}>
              <Text style={styles.episode}>{episode.title}</Text>
              <Link
                href={{
                  pathname: "/watch/[episodeId]",
                  params: {
                    episodeId: episode.id,
                    moduleId: MOCK_MODULE_ID,
                    titleId: title.id,
                  },
                }}
                style={styles.link}
              >
                Resolve placeholder stream
              </Link>
            </OledCard>
          ))}
        </>
      ) : (
        <Text style={styles.description}>This title is not in the placeholder catalog.</Text>
      )}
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
});
