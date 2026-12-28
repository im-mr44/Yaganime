import { useMemo, useState } from "react";
import { Link } from "expo-router";
import { ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { OledCard } from "../src/components/OledCard";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { mockCatalog } from "../src/catalog/mockCatalog";
import { colors } from "../src/theme/tokens";

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const results = useMemo(
    () => mockCatalog.filter((title) => title.title.toLowerCase().includes(query.trim().toLowerCase())),
    [query]
  );

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader showBack title="Search" />
      <TextInput
        accessibilityLabel="Search placeholder catalog"
        onChangeText={setQuery}
        placeholder="Search mock catalog"
        placeholderTextColor={colors.textMuted}
        style={styles.input}
        value={query}
      />
      <Text style={styles.note}>All results below are mock / placeholder catalog data.</Text>
      {results.length ? results.map((title) => (
        <OledCard key={title.id}>
          <Text style={styles.title}>{title.title}</Text>
          <Link href={{ pathname: "/title/[id]", params: { id: title.id } }} style={styles.link}>
            Open placeholder
          </Link>
        </OledCard>
      )) : <Text style={styles.empty}>No placeholder titles match your search.</Text>}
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
  input: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.text,
    padding: 14,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    marginBottom: 16,
    marginTop: 10,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: "600",
  },
  link: {
    color: colors.accent,
    fontWeight: "600",
    marginTop: 8,
  },
  empty: {
    color: colors.textMuted,
    marginTop: 24,
  },
});
