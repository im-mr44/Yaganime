import { useEffect, useState } from "react";
import { Link } from "expo-router";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { OledCard } from "../src/components/OledCard";
import { ScreenHeader } from "../src/components/ScreenHeader";
import { catalogService } from "../src/services/catalogService";
import {
  libraryStore,
  selectRecentSearches,
} from "../src/state/libraryStore";
import type { MediaItem, SearchScope } from "../src/types/media";
import { colors } from "../src/theme/tokens";

const scopes: { value: SearchScope; label: string }[] = [
  { value: "all", label: "All" },
  { value: "local", label: "Local" },
  { value: "online", label: "Online" },
];

export default function SearchScreen() {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SearchScope>("all");
  const [results, setResults] = useState<MediaItem[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void libraryStore.hydrate()
      .then(() => {
        setScope(libraryStore.getState().searchScope);
        setRecentSearches(selectRecentSearches(libraryStore.getState()));
      })
      .catch((loadError: unknown) => {
        if (!controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : "Could not load search settings");
        }
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      setLoading(false);
      return () => controller.abort();
    }

    setLoading(true);
    setError(null);
    const timer = setTimeout(() => {
      catalogService.searchCatalog(trimmed, { scope, signal: controller.signal })
        .then(setResults)
        .catch((searchError: unknown) => {
          if (!controller.signal.aborted) {
            setError(searchError instanceof Error ? searchError.message : "Search failed");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, scope]);

  const selectScope = async (nextScope: SearchScope) => {
    try {
      await libraryStore.setSearchScope(nextScope);
      setScope(nextScope);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save search scope");
    }
  };

  const recordSearch = async () => {
    try {
      await libraryStore.recordSearch(query);
      setRecentSearches(selectRecentSearches(libraryStore.getState()));
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save search");
    }
  };

  const removeSearch = async (search: string) => {
    try {
      await libraryStore.removeSearch(search);
      setRecentSearches(selectRecentSearches(libraryStore.getState()));
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : "Could not remove search");
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <ScreenHeader showBack title="Search" />
      <TextInput
        accessibilityLabel="Search catalog"
        onChangeText={setQuery}
        onSubmitEditing={() => void recordSearch()}
        placeholder="Search catalog"
        placeholderTextColor={colors.textMuted}
        returnKeyType="search"
        style={styles.input}
        value={query}
      />
      <View style={styles.scopes}>
        {scopes.map((option) => (
          <Pressable
            accessibilityRole="radio"
            accessibilityState={{ checked: scope === option.value }}
            key={option.value}
            onPress={() => void selectScope(option.value)}
            style={[styles.scope, scope === option.value && styles.scopeSelected]}
          >
            <Text style={styles.scopeText}>{option.label}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? <Text style={styles.note}>Searching…</Text> : null}
      {!!query.trim() && !loading && results.length === 0 && !error ? (
        <Text style={styles.note}>No matching titles.</Text>
      ) : null}
      {results.map((item) => (
        <OledCard key={`${item.moduleId}:${item.id}`}>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.note}>{item.badges?.join(" · ") ?? item.sourceKind}</Text>
          <Link
            href={{
              pathname: "/title/[id]",
              params: { id: item.id, moduleId: item.moduleId },
            }}
            style={styles.link}
          >
            Open details
          </Link>
        </OledCard>
      ))}
      {recentSearches.length > 0 ? (
        <>
          <Text style={styles.heading}>Recent searches</Text>
          {recentSearches.map((search) => (
            <View key={search} style={styles.recent}>
              <Pressable onPress={() => setQuery(search)}>
                <Text style={styles.title}>{search}</Text>
              </Pressable>
              <Pressable accessibilityLabel={`Remove ${search}`} onPress={() => void removeSearch(search)}>
                <Text style={styles.remove}>Remove</Text>
              </Pressable>
            </View>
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
  input: {
    backgroundColor: colors.surfaceElevated,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    color: colors.text,
    padding: 14,
  },
  scopes: {
    flexDirection: "row",
    gap: 8,
    marginVertical: 14,
  },
  scope: {
    borderColor: colors.border,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  scopeSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  scopeText: {
    color: colors.text,
    fontSize: 13,
  },
  note: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 8,
  },
  error: {
    color: colors.accent,
    marginVertical: 10,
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
  heading: {
    color: colors.text,
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 10,
    marginTop: 24,
  },
  recent: {
    alignItems: "center",
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 12,
  },
  remove: {
    color: colors.textMuted,
    fontSize: 12,
  },
});
