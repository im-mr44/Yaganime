import { StyleSheet, Switch, Text, View } from "react-native";
import type { ScraperModule } from "../modules/baseModule";
import { colors } from "../theme/tokens";

interface ModuleToggleRowProps {
  module: ScraperModule;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

export function ModuleToggleRow({ module, enabled, onChange }: ModuleToggleRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        <Text style={styles.name}>{module.name}</Text>
        <Text style={styles.details}>
          {module.engine} · {module.category} · placeholder only
        </Text>
      </View>
      <Switch
        accessibilityLabel={`Enable ${module.name}`}
        onValueChange={onChange}
        thumbColor={colors.text}
        trackColor={{ false: colors.border, true: colors.accent }}
        value={enabled}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: "center",
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  copy: {
    flex: 1,
    paddingRight: 12,
  },
  name: {
    color: colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  details: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 5,
  },
});
