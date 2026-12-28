import type { PropsWithChildren } from "react";
import { StyleSheet, View } from "react-native";
import { colors } from "../theme/tokens";

export function OledCard({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 12,
    padding: 16,
  },
});
