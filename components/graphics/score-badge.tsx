import * as React from "react";
import { Text as RNText, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { scoreBandLabel, scorePalette } from "@/lib/score-style";

type ScoreBadgeProps = {
  score: number;
  isDark?: boolean;
  /** Default compact ring for lists. */
  size?: number;
  /** Show CAUTION / GOOD chip under the number (larger badges). */
  showLabel?: boolean;
};

/**
 * Compact score ring — the list/history staple matching `ScoreGauge`.
 */
export function ScoreBadge({
  score,
  isDark = false,
  size = 44,
  showLabel = false,
}: ScoreBadgeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const colors = scorePalette(clamped);
  const uid = React.useId().replace(/:/g, "");
  const strokeWidth = Math.max(3.5, size * 0.1);
  const r = (size - strokeWidth) / 2 - 1;
  const cx = size / 2;
  const cy = size / 2;
  const c = 2 * Math.PI * r;
  const progress = (clamped / 100) * c;
  const gap = Math.max(0, c - progress);
  const gradId = `badgeGrad-${uid}`;
  const track = isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.1)";
  const numColor = isDark ? "#fafafa" : "#0f172a";

  return (
    <View style={{ alignItems: "center" }}>
      <View
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: size * 0.7,
            height: size * 0.7,
            borderRadius: size,
            backgroundColor: isDark ? colors.softDark : colors.soft,
            opacity: 0.85,
          }}
        />
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <Stop offset="0%" stopColor={colors.from} />
              <Stop offset="100%" stopColor={colors.to} />
            </LinearGradient>
          </Defs>
          <Circle
            cx={cx}
            cy={cy}
            r={r}
            stroke={track}
            strokeWidth={strokeWidth}
            fill="none"
          />
          {clamped > 0 ? (
            <Circle
              cx={cx}
              cy={cy}
              r={r}
              stroke={`url(#${gradId})`}
              strokeWidth={strokeWidth}
              fill="none"
              strokeDasharray={`${progress} ${gap}`}
              strokeLinecap="round"
              rotation={-90}
              originX={cx}
              originY={cy}
            />
          ) : null}
        </Svg>
        <RNText
          style={{
            position: "absolute",
            color: numColor,
            fontSize: Math.max(11, Math.round(size * 0.32)),
            fontWeight: "800",
            letterSpacing: -0.4,
          }}
        >
          {clamped}
        </RNText>
      </View>
      {showLabel ? (
        <View
          style={{
            marginTop: 4,
            paddingHorizontal: 6,
            paddingVertical: 2,
            borderRadius: 999,
            backgroundColor: isDark ? colors.chip : colors.chipLight,
          }}
        >
          <RNText
            style={{
              color: isDark ? colors.chipText : colors.to,
              fontSize: 8,
              fontWeight: "800",
              letterSpacing: 0.6,
            }}
          >
            {scoreBandLabel(clamped)}
          </RNText>
        </View>
      ) : null}
    </View>
  );
}
