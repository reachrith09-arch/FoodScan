import { useRouter } from "expo-router";
import {
  Award,
  CalendarDays,
  ChefHat,
  ChevronRight,
  Compass,
  Flame,
  Gauge,
  Gem,
  Layers,
  Leaf,
  type LucideIcon,
  Moon,
  Search,
  Sparkles,
  Sprout,
  Sun,
  Target,
  Trophy,
  UtensilsCrossed,
  Zap,
} from "lucide-react-native";
import { Pressable, Text as RNText, View } from "react-native";
import { GreenHero, useSurface } from "@/components/ui-surface";
import {
  CHATS_PER_QUEST,
  CHATS_PER_SEAL,
  MAX_BONUS_CHATS,
} from "@/lib/assistant-credits";
import type {
  BadgeIconKey,
  ChallengeIconKey,
  ChallengeProgress,
  GamificationSnapshot,
} from "@/lib/gamification";
import { nextQuestAction } from "@/lib/gamification";
import { THEME } from "@/lib/theme";

const BADGE_ICONS: Record<BadgeIconKey, LucideIcon> = {
  sprout: Sprout,
  compass: Compass,
  search: Search,
  flame: Flame,
  sun: Sun,
  moon: Moon,
  sparkles: Sparkles,
  gem: Gem,
  layers: Layers,
  trophy: Trophy,
  leaf: Leaf,
  zap: Zap,
};

const CHALLENGE_ICONS: Record<ChallengeIconKey, LucideIcon> = {
  utensils: UtensilsCrossed,
  gauge: Gauge,
  calendar: CalendarDays,
  leaf: Leaf,
};

function hexAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  if (h.length !== 6) return hex;
  const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
    .toString(16)
    .padStart(2, "0");
  return `#${h}${a}`;
}

function ProgressTrack({
  progress,
  accent,
  isDark,
}: {
  progress: number;
  accent: string;
  isDark: boolean;
}) {
  const pct = Math.max(0, Math.min(1, progress));
  return (
    <View
      style={{
        height: 10,
        borderRadius: 999,
        backgroundColor: isDark ? "#1f1f1f" : "#e8e9e8",
        overflow: "hidden",
      }}
    >
      <View
        style={{
          width: `${pct * 100}%`,
          height: "100%",
          borderRadius: 999,
          backgroundColor: accent,
        }}
      />
    </View>
  );
}

function SealMedal({
  seal,
  accent,
  Icon,
  unlocked,
  isDark,
}: {
  seal: string;
  accent: string;
  Icon: LucideIcon;
  unlocked: boolean;
  isDark: boolean;
}) {
  const muted = isDark ? "#3f4a42" : "#c5d4cb";
  const ring = unlocked ? accent : muted;
  const fill = unlocked
    ? hexAlpha(accent, isDark ? 0.28 : 0.16)
    : isDark
      ? "#141a16"
      : "#f3f6f4";
  return (
    <View style={{ alignItems: "center", justifyContent: "center" }}>
      <View
        style={{
          width: 58,
          height: 58,
          borderRadius: 18,
          transform: [{ rotate: "45deg" }],
          backgroundColor: ring,
          alignItems: "center",
          justifyContent: "center",
          opacity: unlocked ? 1 : 0.55,
        }}
      >
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 14,
            backgroundColor: fill,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <View
            style={{
              transform: [{ rotate: "-45deg" }],
              alignItems: "center",
            }}
          >
            <Icon
              size={20}
              color={unlocked ? accent : muted}
              strokeWidth={2.3}
            />
            <RNText
              style={{
                marginTop: 2,
                fontSize: 8,
                fontWeight: "800",
                letterSpacing: 0.6,
                color: unlocked ? accent : muted,
              }}
            >
              {seal}
            </RNText>
          </View>
        </View>
      </View>
    </View>
  );
}

function challengeProgressValue(c: ChallengeProgress): number {
  if (c.metric === "avg_score" || c.metric === "best_score") {
    return c.done ? 1 : Math.min(1, c.current / Math.max(c.target, 1));
  }
  return c.target > 0 ? c.current / c.target : 0;
}

export function WeeklyQuestsPanel({
  snapshot,
  isDark,
}: {
  snapshot: GamificationSnapshot;
  isDark: boolean;
}) {
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);

  const nextHint = nextQuestAction(snapshot.challenges);
  const openCount = snapshot.challenges.filter((c) => !c.done).length;

  return (
    <View style={{ gap: 10 }}>
      <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}>
        {snapshot.weekLabel}
        {openCount === 0
          ? " · all quests cleared."
          : ` · next: ${nextHint.toLowerCase()}.`}{" "}
        Each clear earns +{CHATS_PER_QUEST} Sprout chat (max {MAX_BONUS_CHATS}{" "}
        banked).
      </RNText>
      {snapshot.challenges.map((c) => {
        const Icon = CHALLENGE_ICONS[c.icon] ?? Target;
        const progress = challengeProgressValue(c);
        return (
          <View
            key={c.id}
            style={{
              borderRadius: 18,
              borderWidth: 1,
              borderColor: c.done ? hexAlpha(c.accent, 0.45) : border,
              backgroundColor: c.done
                ? hexAlpha(c.accent, isDark ? 0.16 : 0.08)
                : inputBg,
              padding: 14,
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <View
                style={{
                  width: 44,
                  height: 44,
                  borderRadius: 14,
                  backgroundColor: hexAlpha(c.accent, isDark ? 0.28 : 0.14),
                  alignItems: "center",
                  justifyContent: "center",
                  borderWidth: 1,
                  borderColor: hexAlpha(c.accent, 0.35),
                }}
              >
                <Icon size={20} color={c.accent} strokeWidth={2.2} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <RNText
                  style={{
                    color: textMuted,
                    fontSize: 11,
                    fontWeight: "700",
                    letterSpacing: 0.4,
                    textTransform: "uppercase",
                  }}
                >
                  {c.hook}
                </RNText>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 15,
                    fontWeight: "800",
                    marginTop: 1,
                  }}
                >
                  {c.title}
                </RNText>
              </View>
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: c.done
                    ? hexAlpha(c.accent, 0.2)
                    : isDark
                      ? "#1a241c"
                      : "#eef5f0",
                }}
              >
                <RNText
                  style={{
                    color: c.done ? c.accent : textMuted,
                    fontSize: 12,
                    fontWeight: "800",
                  }}
                >
                  {c.done
                    ? "Cleared"
                    : c.metric === "avg_score" || c.metric === "best_score"
                      ? `${c.current}`
                      : `${c.current}/${c.target}`}
                </RNText>
              </View>
            </View>
            <RNText style={{ color: textMuted, fontSize: 12, lineHeight: 17 }}>
              {c.description}
            </RNText>
            <ProgressTrack
              progress={progress}
              accent={c.accent}
              isDark={isDark}
            />
          </View>
        );
      })}
    </View>
  );
}

export function SealsPanel({
  snapshot,
  isDark,
}: {
  snapshot: GamificationSnapshot;
  isDark: boolean;
}) {
  const { textPrimary, textMuted, border, inputBg } = useSurface(isDark);
  const unlockedCount = snapshot.badges.filter((b) => b.unlocked).length;
  const nextSeal = snapshot.badges.find((b) => !b.unlocked);

  return (
    <View style={{ gap: 12 }}>
      <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}>
        {unlockedCount} of {snapshot.badges.length} seals earned
        {nextSeal
          ? ` · next up: ${nextSeal.title}.`
          : " · collection complete."}{" "}
        Each seal earns +{CHATS_PER_SEAL} Sprout chat (max {MAX_BONUS_CHATS}{" "}
        banked).
      </RNText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {snapshot.badges.map((b) => {
          const Icon = BADGE_ICONS[b.icon] ?? Sparkles;
          return (
            <View
              key={b.id}
              style={{
                width: "47%",
                flexGrow: 1,
                minWidth: 140,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: b.unlocked ? hexAlpha(b.accent, 0.4) : border,
                backgroundColor: b.unlocked
                  ? hexAlpha(b.accent, isDark ? 0.14 : 0.07)
                  : inputBg,
                padding: 12,
                gap: 10,
                opacity: b.unlocked ? 1 : 0.72,
              }}
            >
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <SealMedal
                  seal={b.seal}
                  accent={b.accent}
                  Icon={Icon}
                  unlocked={b.unlocked}
                  isDark={isDark}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <RNText
                    style={{
                      color: b.unlocked ? b.accent : textMuted,
                      fontSize: 10,
                      fontWeight: "800",
                      letterSpacing: 0.5,
                      textTransform: "uppercase",
                    }}
                  >
                    {b.unlocked ? "Earned" : "Sealed"}
                  </RNText>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 13,
                      fontWeight: "800",
                      marginTop: 2,
                      lineHeight: 17,
                    }}
                    numberOfLines={2}
                  >
                    {b.title}
                  </RNText>
                </View>
              </View>
              <RNText
                style={{ color: textMuted, fontSize: 11, lineHeight: 15 }}
                numberOfLines={3}
              >
                {b.description}
              </RNText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Insights hero — streak plus the two highest-value weekly destinations. */
export function GamificationCard({
  snapshot,
  isDark,
}: {
  snapshot: GamificationSnapshot;
  isDark: boolean;
}) {
  const router = useRouter();
  const dayWord = snapshot.currentStreak === 1 ? "day" : "days";
  const questHint = nextQuestAction(snapshot.challenges);

  return (
    <View style={{ marginBottom: 16 }}>
      <GreenHero isDark={isDark} minHeight={184}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "stretch",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <View
            style={{
              width: "28%",
              minWidth: 0,
              justifyContent: "center",
            }}
            accessibilityLabel={
              snapshot.currentStreak === 0
                ? "Scan streak 0. Start a simmer"
                : `Scan streak ${snapshot.currentStreak} ${dayWord} simmer`
            }
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
              }}
            >
              <Flame size={16} color="rgba(255,255,255,0.95)" strokeWidth={2} />
              <RNText
                style={{
                  color: "rgba(255,255,255,0.85)",
                  fontSize: 12,
                  fontWeight: "600",
                }}
              >
                Streak
              </RNText>
            </View>

            <RNText
              style={{
                color: THEME.white,
                fontSize: 56,
                fontWeight: "700",
                letterSpacing: -2,
                lineHeight: 60,
                marginTop: 6,
              }}
            >
              {snapshot.currentStreak}
            </RNText>

            <RNText
              style={{
                color: "rgba(255,255,255,0.9)",
                fontSize: 14,
                fontWeight: "500",
                marginTop: 2,
              }}
              numberOfLines={2}
            >
              {snapshot.currentStreak === 0
                ? "Start a simmer"
                : `${dayWord} simmer`}
            </RNText>
          </View>

          <View
            style={{
              flex: 1,
              minWidth: 0,
              gap: 8,
              justifyContent: "center",
            }}
          >
            <HeroLink
              icon={CalendarDays}
              title="Weekly digest"
              subtitle="Patterns and one clear action"
              onPress={() => router.push("/weekly-digest")}
            />
            <HeroLink
              icon={ChefHat}
              title="Recipe book"
              subtitle="Cook from meals you scanned"
              onPress={() => router.push("/recipes")}
            />
          </View>
        </View>
      </GreenHero>
      <View
        style={{
          width: "100%",
          gap: 10,
          marginTop: 10,
        }}
      >
        <CompactLink
          icon={Target}
          title="Quests"
          subtitle={questHint}
          isDark={isDark}
          onPress={() => router.push("/weekly-quests")}
        />
        <CompactLink
          icon={Award}
          title="Goals"
          subtitle="Edit your health goals"
          isDark={isDark}
          onPress={() => router.push("/(tabs)/profile")}
        />
      </View>
    </View>
  );
}

function CompactLink({
  icon: Icon,
  title,
  subtitle,
  isDark,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  isDark: boolean;
  onPress: () => void;
}) {
  const { cardBg, border, textPrimary, textMuted } = useSurface(isDark);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
      style={{
        width: "100%",
        minHeight: 64,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        borderRadius: 18,
        borderWidth: isDark ? 1 : 0,
        borderColor: border,
        backgroundColor: cardBg,
        paddingHorizontal: 14,
        paddingVertical: 11,
        ...(!isDark ? THEME.shadowCard : null),
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 13,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: isDark ? "rgba(34,197,94,0.16)" : THEME.primaryLight,
        }}
      >
        <Icon size={19} color={THEME.primaryBright} strokeWidth={2.2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <RNText
          numberOfLines={1}
          style={{ color: textPrimary, fontSize: 14, fontWeight: "800" }}
        >
          {title}
        </RNText>
        <RNText
          numberOfLines={1}
          style={{ color: textMuted, fontSize: 11.5, marginTop: 3 }}
        >
          {subtitle}
        </RNText>
      </View>
      <ChevronRight size={15} color={THEME.primaryBright} strokeWidth={2.4} />
    </Pressable>
  );
}

function HeroLink({
  icon: Icon,
  title,
  subtitle,
  onPress,
}: {
  icon: LucideIcon;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${subtitle}`}
    >
      {({ pressed }) => (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            gap: 8,
            minHeight: 60,
            paddingVertical: 9,
            paddingLeft: 8,
            paddingRight: 9,
            borderRadius: 16,
            backgroundColor: pressed
              ? "rgba(255,255,255,0.28)"
              : "rgba(255,255,255,0.2)",
            borderWidth: 1,
            borderColor: pressed
              ? "rgba(255,255,255,0.45)"
              : "rgba(255,255,255,0.32)",
          }}
        >
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: 10,
              backgroundColor: "rgba(255,255,255,0.2)",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon size={16} color={THEME.white} strokeWidth={2.2} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <RNText
              style={{
                color: THEME.white,
                fontSize: 13.5,
                fontWeight: "700",
                letterSpacing: -0.2,
              }}
              numberOfLines={2}
            >
              {title}
            </RNText>
            <RNText
              style={{
                color: "rgba(255,255,255,0.85)",
                fontSize: 11.5,
                fontWeight: "500",
                marginTop: 2,
              }}
              numberOfLines={2}
            >
              {subtitle}
            </RNText>
          </View>
          <ChevronRight
            size={14}
            color="rgba(255,255,255,0.85)"
            strokeWidth={2.4}
          />
        </View>
      )}
    </Pressable>
  );
}
