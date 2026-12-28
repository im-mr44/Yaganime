import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { OledCard } from "../src/components/OledCard";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { mockCatalog } from "../src/catalog/mockCatalog";
import { colors } from "../src/theme/tokens";

export default function HomeScreen() {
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
      {mockCatalog.map((title) => (
        <OledCard key={title.id}>
          <Text style={styles.mock}>MOCK / PLACEHOLDER</Text>
          <Text style={styles.title}>{title.title}</Text>
          <Text style={styles.description}>{title.description}</Text>
          <Link href={{ pathname: "/title/[id]", params: { id: title.id } }} style={styles.link}>
            View placeholder title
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
});
