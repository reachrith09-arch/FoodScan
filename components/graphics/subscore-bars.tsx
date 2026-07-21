import {
  AlertTriangle,
  Cog,
  Flame,
  FlaskConical,
  Heart,
} from "lucide-react-native";
import type * as React from "react";
import { StyleSheet, View } from "react-native";
import { Text } from "@/components/ui/text";
import { scorePalette } from "@/lib/score-style";
import { THEME } from "@/lib/theme";

const BAR_HEIGHT = 8;
const ROW_MIN_HEIGHT = 44;

interface BarProps {
  label: string;
  value: number; // 0-100
  isDark?: boolean;
}

const LABEL_ICONS: Record<
  string,
  React.ComponentType<{ size?: number; color?: string }>
> = {
  "Allergen safety": AlertTriangle,
  Nutrition: Flame,
  Additives: FlaskConical,
  Processing: Cog,
  "Diet fit": Heart,
};

function Bar({ label, value, isDark }: BarProps) {
  const v = Math.max(0, Math.min(100, Number(value) ?? 0));
  const colors = scorePalette(v);
  const labelColor = isDark ? "#f4f4f5" : THEME.darkGrey;
  const valueColor = isDark ? colors.chipText : colors.to;
  const Icon = LABEL_ICONS[label] ?? null;
  const iconColor = isDark ? colors.chipText : colors.to;

  return (
    <View
      style={[
        styles.barRow,
        {
          backgroundColor: isDark ? "#121a14" : "#ffffff",
          borderColor: isDark ? "#243328" : THEME.borderLight,
        },
      ]}
    >
      <View style={styles.barLabelRow}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <View
            style={{
              width: 28,
              height: 28,
              borderRadius: 9,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark ? colors.chip : colors.chipLight,
            }}
          >
            {Icon ? <Icon size={14} color={iconColor} /> : null}
          </View>
          <Text style={[styles.barLabel, { color: labelColor }]}>{label}</Text>
        </View>
        <Text
          style={[styles.barValue, { color: valueColor, fontWeight: "800" }]}
        >
          {Math.round(v)}
        </Text>
      </View>
      <View
        style={[
          styles.track,
          { backgroundColor: isDark ? "#1e2a22" : "#eef5f0" },
        ]}
      >
        <View
          style={[
            styles.fill,
            {
              width: `${v}%`,
              minWidth: v > 0 ? 4 : 0,
              backgroundColor: colors.solid,
            },
          ]}
        />
      </View>
    </View>
  );
}

export function SubscoreBars({
  subscores,
  isDark = false,
}: {
  subscores: {
    allergens?: number;
    nutrition?: number;
    additives?: number;
    processing?: number;
    dietFit?: number;
  };
  isDark?: boolean;
}) {
  const s = subscores ?? {};
  const allergens = Number(s.allergens ?? 0);
  const nutrition = Number(s.nutrition ?? 0);
  const additives = Number(s.additives ?? 0);
  const processing = Number(s.processing ?? 0);
  const dietFit = Number(s.dietFit ?? 0);

  return (
    <View style={styles.container}>
      <Bar
        label="Allergen safety"
        value={Math.round(allergens)}
        isDark={isDark}
      />
      <Bar label="Nutrition" value={nutrition} isDark={isDark} />
      <Bar label="Additives" value={additives} isDark={isDark} />
      <Bar label="Processing" value={processing} isDark={isDark} />
      <Bar label="Diet fit" value={dietFit} isDark={isDark} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    minWidth: 140,
    gap: 10,
  },
  barRow: {
    minHeight: ROW_MIN_HEIGHT,
    width: "100%",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  barLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  barLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  barValue: {
    fontSize: 14,
  },
  track: {
    height: BAR_HEIGHT,
    width: "100%",
    borderRadius: BAR_HEIGHT / 2,
    overflow: "hidden",
  },
  fill: {
    height: BAR_HEIGHT,
    borderRadius: BAR_HEIGHT / 2,
  },
});
