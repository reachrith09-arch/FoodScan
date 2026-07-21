import * as React from "react";
import { Text as RNText, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Stop } from "react-native-svg";
import { scoreBandLabel, scorePalette } from "@/lib/score-style";

interface ScoreGaugeProps {
  score: number; // 0-100
  label?: string;
  size?: number;
  isDark?: boolean;
  /** When false, only the ring + number (parent can show the band pill). */
  showLabel?: boolean;
}

export function ScoreGauge({
  score,
  label,
  size = 120,
  isDark = false,
  showLabel = true,
}: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const colors = scorePalette(clamped);
  const displayLabel = label?.trim() || scoreBandLabel(clamped);
  const uid = React.useId().replace(/:/g, "");

  const strokeWidth = Math.max(11, Math.round(size * 0.11));
  const pad = Math.max(6, Math.round(strokeWidth * 0.55));
  const svgSize = size + pad * 2;
  const cx = svgSize / 2;
  const cy = svgSize / 2;
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const progress = (clamped / 100) * circumference;
  const gap = Math.max(0, circumference - progress);

  const angleRad = (-90 + (clamped / 100) * 360) * (Math.PI / 180);
  const knobX = cx + r * Math.cos(angleRad);
  const knobY = cy + r * Math.sin(angleRad);

  const scoreColor = isDark ? "#fafafa" : "#0f172a";
  const trackColor = isDark ? "rgba(255,255,255,0.1)" : "rgba(15,23,42,0.1)";
  const glow = isDark ? colors.softDark : colors.soft;
  const gradId = `scoreGrad-${uid}`;

  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: svgSize,
          height: svgSize,
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: size * 0.58,
            height: size * 0.58,
            borderRadius: size,
            backgroundColor: glow,
          }}
        />

        <Svg width={svgSize} height={svgSize}>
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
            stroke={trackColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
          />

          {clamped > 0 ? (
            <Circle
              cx={cx}
              cy={cy}
              r={r}
              stroke={`url(#${gradId})`}
              strokeWidth={strokeWidth + 6}
              fill="none"
              strokeDasharray={`${progress} ${gap}`}
              strokeLinecap="round"
              strokeOpacity={0.22}
              rotation={-90}
              originX={cx}
              originY={cy}
            />
          ) : null}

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

          {clamped > 0 ? (
            <>
              <Circle
                cx={knobX}
                cy={knobY}
                r={strokeWidth * 0.5}
                fill={colors.to}
                opacity={0.3}
              />
              <Circle
                cx={knobX}
                cy={knobY}
                r={strokeWidth * 0.34}
                fill={isDark ? "#0a0a0a" : "#ffffff"}
                stroke={colors.from}
                strokeWidth={2}
              />
            </>
          ) : null}
        </Svg>

        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            top: 0,
            bottom: 0,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <RNText
            style={{
              color: scoreColor,
              fontSize: Math.max(26, Math.round(size * 0.3)),
              fontWeight: "800",
              letterSpacing: -1.2,
              lineHeight: Math.max(30, Math.round(size * 0.34)),
            }}
          >
            {clamped}
          </RNText>
        </View>
      </View>

      {showLabel ? (
        <View
          style={{
            marginTop: 8,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: 999,
            backgroundColor: isDark ? colors.chip : colors.chipLight,
            alignSelf: "center",
          }}
        >
          <RNText
            style={{
              color: isDark ? colors.chipText : colors.to,
              fontSize: size < 110 ? 9 : 10,
              fontWeight: "800",
              letterSpacing: 1.1,
              textTransform: "uppercase",
            }}
          >
            {displayLabel}
          </RNText>
        </View>
      ) : null}
    </View>
  );
}
