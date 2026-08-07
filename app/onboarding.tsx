import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import {
  BookOpen,
  Camera,
  ChartColumnIncreasing,
  ChevronLeft,
  ChevronRight,
  Leaf,
  List,
  ScanBarcode,
  ShoppingBasket,
  Sparkles,
  UserRound,
} from "lucide-react-native";
import * as React from "react";
import {
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  Text as RNText,
  useColorScheme,
  View,
} from "react-native";
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  FadeInUp,
  interpolate,
  SharedValue,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scoreBandLabel, scorePalette } from "@/lib/score-style";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";
import { useOnboarding } from "@/lib/use-settings";

const { width: SCREEN_W } = Dimensions.get("window");

type SlideKey =
  | "welcome"
  | "scan"
  | "try"
  | "profile"
  | "insights"
  | "kitchen"
  | "ready";

type Slide = {
  key: SlideKey;
  title: string;
  body: string;
  hint?: string;
};

const SLIDES: Slide[] = [
  {
    key: "welcome",
    title: "Welcome to FoodScan",
    body: "See what’s really in your food — scored for your body, not a generic label.",
  },
  {
    key: "scan",
    title: "Scan it your way",
    body: "Barcode, meal photo, search, or receipt. Get a clear score in seconds.",
  },
  {
    key: "try",
    title: "Try a sample score",
    body: "Tap a food to see how FoodScan turns a product into a clear comparison score.",
    hint: "Optional — tap any food",
  },
  {
    key: "profile",
    title: "Made for your profile",
    body: "Allergies, diet, and goals shape every score so recommendations actually fit you.",
  },
  {
    key: "insights",
    title: "Track what matters",
    body: "Insights, weekly digests, streaks, and goals help you notice patterns over time.",
  },
  {
    key: "kitchen",
    title: "Cook & shop smarter",
    body: "Browse profile-safe recipes and build a shopping list from the meals you choose.",
  },
  {
    key: "ready",
    title: "Let’s get started",
    body: "Personalize your profile anytime, then scan your first food to see FoodScan in action.",
  },
];

const SAMPLE_FOODS = [
  { id: "apple", label: "Apple", emoji: "🍎", score: 88, note: "Simple whole food" },
  { id: "yogurt", label: "Yogurt", emoji: "🥛", score: 71, note: "Check sugar & additives" },
  { id: "chips", label: "Chips", emoji: "🍟", score: 34, note: "Higher processing" },
] as const;

function FloatingOrb({
  color,
  size,
  style,
}: {
  color: string;
  size: number;
  style?: object;
}) {
  return (
    <View
      pointerEvents="none"
      style={[
        {
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

function usePageProgress(active: SharedValue<number>, index: number) {
  return useAnimatedStyle(() => {
    const p = 1 - Math.min(1, Math.abs(active.value - index));
    return {
      opacity: interpolate(p, [0, 1], [0.35, 1], Extrapolation.CLAMP),
      transform: [
        { scale: interpolate(p, [0, 1], [0.88, 1], Extrapolation.CLAMP) },
        { translateY: interpolate(p, [0, 1], [18, 0], Extrapolation.CLAMP) },
      ],
    };
  });
}

function WelcomeArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const bob = useSharedValue(0);
  React.useEffect(() => {
    bob.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [bob]);

  const wrap = usePageProgress(active, index);
  const leafStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  return (
    <Animated.View
      style={[{ alignItems: "center", justifyContent: "center", height: 260 }, wrap]}
    >
      <FloatingOrb color="rgba(21,128,61,0.12)" size={220} style={{ top: 20 }} />
      <FloatingOrb color="rgba(22,163,74,0.18)" size={140} style={{ top: 60, left: 40 }} />
      <Animated.View
        style={[
          {
            width: 112,
            height: 112,
            borderRadius: 36,
            backgroundColor: "#15803d",
            alignItems: "center",
            justifyContent: "center",
            ...THEME.shadowButton,
          },
          leafStyle,
        ]}
      >
        <Leaf size={52} color="#fff" strokeWidth={2.2} />
      </Animated.View>
      <View
        style={{
          marginTop: 18,
          paddingHorizontal: 14,
          paddingVertical: 8,
          borderRadius: 999,
          backgroundColor: "rgba(21,128,61,0.12)",
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Sparkles size={14} color="#15803d" />
        <RNText
          style={{
            marginLeft: 6,
            fontFamily: FONT.semibold,
            color: "#15803d",
            fontSize: 13,
          }}
        >
          Personal food scores
        </RNText>
      </View>
    </Animated.View>
  );
}

function ScanArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const bob = useSharedValue(0);
  React.useEffect(() => {
    bob.value = withRepeat(
      withSequence(
        withTiming(-5, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [bob]);

  const wrap = usePageProgress(active, index);
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value }],
  }));

  const methods = [
    { Icon: Camera, label: "Photo" },
    { Icon: List, label: "Search" },
    { Icon: ScanBarcode, label: "Barcode" },
  ] as const;

  return (
    <Animated.View
      style={[
        { alignItems: "center", justifyContent: "center", height: 280, width: "100%" },
        wrap,
      ]}
    >
      <FloatingOrb color="rgba(21,128,61,0.10)" size={240} style={{ top: 8 }} />
      <Animated.View
        style={[
          {
            width: "100%",
            maxWidth: 320,
            borderRadius: 28,
            backgroundColor: "#15803d",
            padding: 20,
            minHeight: 148,
            justifyContent: "space-between",
            overflow: "hidden",
            ...THEME.shadowButton,
          },
          cardStyle,
        ]}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            right: -36,
            top: -40,
            width: 150,
            height: 150,
            borderRadius: 75,
            backgroundColor: "rgba(255,255,255,0.08)",
          }}
        />
        <View
          style={{
            width: 48,
            height: 48,
            borderRadius: 16,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "rgba(255,255,255,0.18)",
          }}
        >
          <ScanBarcode size={26} color="#fff" strokeWidth={2.3} />
        </View>
        <View style={{ marginTop: 18 }}>
          <RNText
            style={{
              color: "#fff",
              fontSize: 22,
              fontFamily: FONT.bold,
              letterSpacing: -0.4,
            }}
          >
            Scan barcode
          </RNText>
          <RNText
            style={{
              color: "rgba(255,255,255,0.85)",
              fontSize: 14,
              marginTop: 4,
              fontFamily: FONT.regular,
            }}
          >
            Point your camera at any product
          </RNText>
        </View>
      </Animated.View>

      <View
        style={{
          marginTop: 14,
          width: "100%",
          maxWidth: 320,
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        {methods.map(({ Icon, label }) => (
          <View
            key={label}
            style={{
              width: "31%",
              borderRadius: 18,
              backgroundColor: "#fff",
              paddingVertical: 12,
              paddingHorizontal: 8,
              alignItems: "center",
              ...THEME.shadowCard,
            }}
          >
            <View
              style={{
                width: 34,
                height: 34,
                borderRadius: 11,
                backgroundColor: THEME.primaryLight,
                alignItems: "center",
                justifyContent: "center",
                marginBottom: 6,
              }}
            >
              <Icon size={18} color="#15803d" strokeWidth={2.2} />
            </View>
            <RNText
              style={{
                fontFamily: FONT.semibold,
                fontSize: 12,
                color: THEME.darkGrey,
              }}
            >
              {label}
            </RNText>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

function TryScoreArt({
  active,
  index,
  selectedId,
  onSelect,
}: {
  active: SharedValue<number>;
  index: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const wrap = usePageProgress(active, index);
  const selected = SAMPLE_FOODS.find((f) => f.id === selectedId) ?? null;
  const palette = selected ? scorePalette(selected.score) : null;
  const reveal = useSharedValue(0);

  React.useEffect(() => {
    if (!selected) {
      reveal.value = 0;
      return;
    }
    reveal.value = 0;
    reveal.value = withSpring(1, { damping: 14, stiffness: 160 });
  }, [reveal, selected]);

  const resultStyle = useAnimatedStyle(() => ({
    opacity: reveal.value,
    transform: [
      { scale: interpolate(reveal.value, [0, 1], [0.92, 1]) },
      { translateY: interpolate(reveal.value, [0, 1], [10, 0]) },
    ],
  }));

  return (
    <Animated.View style={[{ height: 270, justifyContent: "center" }, wrap]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {SAMPLE_FOODS.map((food) => {
          const isOn = food.id === selectedId;
          return (
            <Pressable
              key={food.id}
              onPress={() => onSelect(food.id)}
              accessibilityRole="button"
              accessibilityLabel={`Try sample score for ${food.label}`}
              style={{
                width: (SCREEN_W - 56 - 16) / 3,
                borderRadius: 20,
                backgroundColor: isOn ? "rgba(21,128,61,0.12)" : "#fff",
                borderWidth: isOn ? 2 : 1,
                borderColor: isOn ? "#15803d" : THEME.borderLight,
                paddingVertical: 14,
                alignItems: "center",
                ...(!isOn ? THEME.shadowCard : {}),
              }}
            >
              <RNText style={{ fontSize: 28 }}>{food.emoji}</RNText>
              <RNText
                style={{
                  marginTop: 8,
                  fontFamily: FONT.semibold,
                  fontSize: 13,
                  color: THEME.darkGrey,
                }}
              >
                {food.label}
              </RNText>
            </Pressable>
          );
        })}
      </View>

      <Animated.View
        style={[
          {
            marginTop: 14,
            borderRadius: 22,
            backgroundColor: "#fff",
            padding: 16,
            minHeight: 110,
            justifyContent: "center",
            ...THEME.shadowCard,
          },
          selected ? resultStyle : null,
        ]}
      >
        {selected && palette ? (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <View
              style={{
                width: 64,
                height: 64,
                borderRadius: 20,
                backgroundColor: palette.soft,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 14,
              }}
            >
              <RNText
                style={{
                  fontFamily: FONT.bold,
                  fontSize: 22,
                  color: palette.solid,
                }}
              >
                {selected.score}
              </RNText>
            </View>
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  fontFamily: FONT.bold,
                  fontSize: 16,
                  color: THEME.darkGrey,
                }}
              >
                {selected.label}
              </RNText>
              <RNText
                style={{
                  marginTop: 2,
                  fontFamily: FONT.semibold,
                  fontSize: 12,
                  color: palette.solid,
                }}
              >
                {scoreBandLabel(selected.score)}
              </RNText>
              <RNText
                style={{
                  marginTop: 4,
                  fontFamily: FONT.regular,
                  fontSize: 13,
                  color: THEME.mutedGrey,
                }}
              >
                {selected.note}
              </RNText>
            </View>
          </View>
        ) : (
          <View style={{ alignItems: "center", paddingVertical: 8 }}>
            <ScanBarcode size={28} color="#15803d" strokeWidth={2.2} />
            <RNText
              style={{
                marginTop: 10,
                fontFamily: FONT.medium,
                fontSize: 14,
                color: THEME.mutedGrey,
                textAlign: "center",
              }}
            >
              Tap a food above to preview a score
            </RNText>
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

function ProfileArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const wrap = usePageProgress(active, index);
  const tags = ["Allergy-aware", "Diet fit", "Goals"];

  return (
    <Animated.View
      style={[{ alignItems: "center", justifyContent: "center", height: 260 }, wrap]}
    >
      <FloatingOrb color="rgba(21,128,61,0.12)" size={210} style={{ top: 24 }} />
      <View
        style={{
          width: 100,
          height: 100,
          borderRadius: 50,
          backgroundColor: "#15803d",
          alignItems: "center",
          justifyContent: "center",
          ...THEME.shadowButton,
        }}
      >
        <UserRound size={46} color="#fff" strokeWidth={2.1} />
      </View>
      <View
        style={{
          marginTop: 22,
          flexDirection: "row",
          flexWrap: "wrap",
          gap: 8,
          justifyContent: "center",
          maxWidth: 280,
        }}
      >
        {tags.map((t) => (
          <View
            key={t}
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 14,
              backgroundColor: "#fff",
              ...THEME.shadowCard,
            }}
          >
            <RNText
              style={{
                fontFamily: FONT.semibold,
                fontSize: 13,
                color: THEME.darkGrey,
              }}
            >
              {t}
            </RNText>
          </View>
        ))}
      </View>
    </Animated.View>
  );
}

function InsightBar({
  heightFactor,
  highlight,
  grow,
}: {
  heightFactor: number;
  highlight: boolean;
  grow: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => ({
    height: interpolate(grow.value, [0, 1], [8, 88 * heightFactor]),
    opacity: interpolate(grow.value, [0, 1], [0.3, 1]),
  }));
  return (
    <Animated.View
      style={[
        {
          flex: 1,
          borderRadius: 8,
          backgroundColor: highlight ? "#15803d" : "rgba(21,128,61,0.22)",
        },
        style,
      ]}
    />
  );
}

function InsightsArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const wrap = usePageProgress(active, index);
  const bars = [0.45, 0.7, 0.55, 0.9, 0.62, 0.78, 0.5];
  const grow = useSharedValue(0);

  React.useEffect(() => {
    grow.value = 0;
    grow.value = withDelay(
      120,
      withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) }),
    );
  }, [grow]);

  return (
    <Animated.View
      style={[{ alignItems: "center", justifyContent: "center", height: 260 }, wrap]}
    >
      <FloatingOrb color="rgba(21,128,61,0.10)" size={230} style={{ top: 16 }} />
      <View
        style={{
          width: SCREEN_W - 72,
          maxWidth: 320,
          borderRadius: 24,
          backgroundColor: "#fff",
          padding: 20,
          ...THEME.shadowCard,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            marginBottom: 16,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              backgroundColor: THEME.primaryLight,
              alignItems: "center",
              justifyContent: "center",
              marginRight: 10,
            }}
          >
            <ChartColumnIncreasing size={22} color="#15803d" />
          </View>
          <View>
            <RNText
              style={{ fontFamily: FONT.bold, fontSize: 16, color: THEME.darkGrey }}
            >
              Weekly digest
            </RNText>
            <RNText
              style={{
                fontFamily: FONT.regular,
                fontSize: 12,
                color: THEME.mutedGrey,
              }}
            >
              Trends · streaks · goals
            </RNText>
          </View>
        </View>
        <View
          style={{
            flexDirection: "row",
            alignItems: "flex-end",
            gap: 8,
            height: 88,
          }}
        >
          {bars.map((h, i) => (
            <InsightBar key={i} heightFactor={h} highlight={i === 3} grow={grow} />
          ))}
        </View>
      </View>
    </Animated.View>
  );
}

function KitchenArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const wrap = usePageProgress(active, index);
  const tilt = useSharedValue(0);
  React.useEffect(() => {
    tilt.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 1600, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
  }, [tilt]);

  const cardA = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(tilt.value, [0, 1], [-6, -2])}deg` },
      { translateY: interpolate(tilt.value, [0, 1], [0, -4]) },
    ],
  }));
  const cardB = useAnimatedStyle(() => ({
    transform: [
      { rotate: `${interpolate(tilt.value, [0, 1], [5, 2])}deg` },
      { translateY: interpolate(tilt.value, [0, 1], [6, 2]) },
    ],
  }));

  return (
    <Animated.View
      style={[{ alignItems: "center", justifyContent: "center", height: 260 }, wrap]}
    >
      <FloatingOrb color="rgba(21,128,61,0.11)" size={220} style={{ top: 20 }} />
      <View
        style={{
          width: 280,
          height: 200,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Animated.View
          style={[
            {
              position: "absolute",
              width: 148,
              borderRadius: 20,
              backgroundColor: "#fff",
              padding: 16,
              left: 8,
              top: 18,
              ...THEME.shadowCard,
            },
            cardA,
          ]}
        >
          <BookOpen size={26} color="#15803d" />
          <RNText
            style={{
              marginTop: 10,
              fontFamily: FONT.bold,
              fontSize: 15,
              color: THEME.darkGrey,
            }}
          >
            Recipe book
          </RNText>
          <RNText
            style={{
              marginTop: 4,
              fontFamily: FONT.regular,
              fontSize: 12,
              color: THEME.mutedGrey,
            }}
          >
            Profile-safe meals
          </RNText>
        </Animated.View>
        <Animated.View
          style={[
            {
              position: "absolute",
              width: 148,
              borderRadius: 20,
              backgroundColor: "#fff",
              padding: 16,
              right: 8,
              top: 72,
              ...THEME.shadowCard,
            },
            cardB,
          ]}
        >
          <ShoppingBasket size={26} color="#15803d" />
          <RNText
            style={{
              marginTop: 10,
              fontFamily: FONT.bold,
              fontSize: 15,
              color: THEME.darkGrey,
            }}
          >
            Shopping list
          </RNText>
          <RNText
            style={{
              marginTop: 4,
              fontFamily: FONT.regular,
              fontSize: 12,
              color: THEME.mutedGrey,
            }}
          >
            From any recipe
          </RNText>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

function ReadyArt({
  active,
  index,
}: {
  active: SharedValue<number>;
  index: number;
}) {
  const wrap = usePageProgress(active, index);
  const pop = useSharedValue(0.9);
  React.useEffect(() => {
    pop.value = withSpring(1, { damping: 10, stiffness: 140 });
  }, [pop]);
  const badge = useAnimatedStyle(() => ({
    transform: [{ scale: pop.value }],
  }));

  return (
    <Animated.View
      style={[{ alignItems: "center", justifyContent: "center", height: 260 }, wrap]}
    >
      <FloatingOrb color="rgba(21,128,61,0.14)" size={230} style={{ top: 18 }} />
      <Animated.View
        style={[
          {
            width: 120,
            height: 120,
            borderRadius: 40,
            backgroundColor: "#15803d",
            alignItems: "center",
            justifyContent: "center",
            ...THEME.shadowButton,
          },
          badge,
        ]}
      >
        <Sparkles size={52} color="#fff" strokeWidth={2.1} />
      </Animated.View>
      <RNText
        style={{
          marginTop: 20,
          fontFamily: FONT.semibold,
          fontSize: 15,
          color: "#15803d",
        }}
      >
        You’re ready to scan
      </RNText>
    </Animated.View>
  );
}

function Dot({
  index,
  scrollX,
}: {
  index: number;
  scrollX: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const input = [
      (index - 1) * SCREEN_W,
      index * SCREEN_W,
      (index + 1) * SCREEN_W,
    ];
    return {
      width: interpolate(scrollX.value, input, [8, 22, 8], Extrapolation.CLAMP),
      opacity: interpolate(
        scrollX.value,
        input,
        [0.35, 1, 0.35],
        Extrapolation.CLAMP,
      ),
    };
  });
  return (
    <Animated.View
      style={[
        {
          height: 8,
          borderRadius: 999,
          backgroundColor: "#15803d",
          marginHorizontal: 3,
        },
        style,
      ]}
    />
  );
}

export default function OnboardingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { dismissOnboarding } = useOnboarding();
  const listRef = React.useRef<Animated.FlatList<Slide>>(null);
  const [page, setPage] = React.useState(0);
  const [sampleFoodId, setSampleFoodId] = React.useState<string | null>(null);
  const scrollX = useSharedValue(0);
  const pageProgress = useSharedValue(0);
  const finishing = React.useRef(false);

  const bg = isDark ? THEME.darkBg : THEME.bgLightTop;
  const textPrimary = isDark ? THEME.white : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;

  const finish = React.useCallback(async () => {
    if (finishing.current) return;
    finishing.current = true;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await dismissOnboarding();
    router.replace("/(tabs)");
  }, [dismissOnboarding, router]);

  const goNext = React.useCallback(() => {
    if (page >= SLIDES.length - 1) {
      void finish();
      return;
    }
    void Haptics.selectionAsync();
    const next = page + 1;
    listRef.current?.scrollToIndex({ index: next, animated: true });
    setPage(next);
  }, [finish, page]);

  const goBack = React.useCallback(() => {
    if (page <= 0) return;
    void Haptics.selectionAsync();
    const prev = page - 1;
    listRef.current?.scrollToIndex({ index: prev, animated: true });
    setPage(prev);
  }, [page]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      scrollX.value = e.contentOffset.x;
      pageProgress.value = e.contentOffset.x / SCREEN_W;
    },
  });

  const onMomentumEnd = React.useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const next = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
      if (next !== page) {
        void Haptics.selectionAsync();
        setPage(next);
      }
    },
    [page],
  );

  const selectFood = React.useCallback((id: string) => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSampleFoodId(id);
  }, []);

  const isLast = page === SLIDES.length - 1;

  return (
    <View style={{ flex: 1, backgroundColor: bg }}>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -80,
          left: -60,
          width: 280,
          height: 280,
          borderRadius: 140,
          backgroundColor: isDark
            ? "rgba(22,163,74,0.12)"
            : "rgba(21,128,61,0.10)",
        }}
      />
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          bottom: 120,
          right: -80,
          width: 260,
          height: 260,
          borderRadius: 130,
          backgroundColor: isDark
            ? "rgba(21,128,61,0.10)"
            : "rgba(22,163,74,0.08)",
        }}
      />

      <View
        style={{
          paddingTop: 8,
          paddingHorizontal: 20,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <Animated.View entering={FadeIn.duration(400)}>
          <RNText
            style={{
              fontFamily: FONT.bold,
              fontSize: 18,
              color: "#15803d",
              letterSpacing: -0.3,
            }}
          >
            FoodScan
          </RNText>
        </Animated.View>
        {!isLast ? (
          <Animated.View entering={FadeIn.delay(150).duration(400)}>
            <Pressable
              onPress={() => void finish()}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
              hitSlop={12}
              style={{
                paddingHorizontal: 14,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: isDark
                  ? "rgba(255,255,255,0.08)"
                  : "rgba(0,0,0,0.05)",
              }}
            >
              <RNText
                style={{
                  fontFamily: FONT.semibold,
                  fontSize: 14,
                  color: textMuted,
                }}
              >
                Skip
              </RNText>
            </Pressable>
          </Animated.View>
        ) : (
          <View style={{ width: 64 }} />
        )}
      </View>

      <Animated.FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        onMomentumScrollEnd={onMomentumEnd}
        getItemLayout={(_, i) => ({
          length: SCREEN_W,
          offset: SCREEN_W * i,
          index: i,
        })}
        renderItem={({ item, index }) => (
          <View style={{ width: SCREEN_W, paddingHorizontal: 28, paddingTop: 12 }}>
            {item.key === "welcome" ? (
              <WelcomeArt active={pageProgress} index={index} />
            ) : null}
            {item.key === "scan" ? (
              <ScanArt active={pageProgress} index={index} />
            ) : null}
            {item.key === "try" ? (
              <TryScoreArt
                active={pageProgress}
                index={index}
                selectedId={sampleFoodId}
                onSelect={selectFood}
              />
            ) : null}
            {item.key === "profile" ? (
              <ProfileArt active={pageProgress} index={index} />
            ) : null}
            {item.key === "insights" ? (
              <InsightsArt active={pageProgress} index={index} />
            ) : null}
            {item.key === "kitchen" ? (
              <KitchenArt active={pageProgress} index={index} />
            ) : null}
            {item.key === "ready" ? (
              <ReadyArt active={pageProgress} index={index} />
            ) : null}

            <Animated.View entering={FadeInUp.delay(80).duration(420)}>
              <RNText
                style={{
                  marginTop: 8,
                  fontFamily: FONT.bold,
                  fontSize: 30,
                  lineHeight: 36,
                  letterSpacing: -0.6,
                  color: textPrimary,
                }}
              >
                {item.title}
              </RNText>
              <RNText
                style={{
                  marginTop: 12,
                  fontFamily: FONT.regular,
                  fontSize: 16,
                  lineHeight: 24,
                  color: textMuted,
                }}
              >
                {item.body}
              </RNText>
              {item.hint ? (
                <RNText
                  style={{
                    marginTop: 8,
                    fontFamily: FONT.medium,
                    fontSize: 12,
                    color: "#15803d",
                  }}
                >
                  {item.hint}
                </RNText>
              ) : null}
            </Animated.View>
          </View>
        )}
      />

      <Animated.View
        entering={FadeInDown.delay(120).duration(400)}
        style={{
          paddingHorizontal: 24,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
          paddingTop: 8,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: 18,
          }}
        >
          {SLIDES.map((_, i) => (
            <Dot key={i} index={i} scrollX={scrollX} />
          ))}
        </View>

        <View
          style={{
            height: 56,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          {page > 0 ? (
            <Pressable
              onPress={goBack}
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={10}
              style={{
                width: 40,
                height: 56,
                alignItems: "center",
                justifyContent: "center",
                marginRight: 4,
              }}
            >
              <ChevronLeft size={24} color="#15803d" strokeWidth={2.4} />
            </Pressable>
          ) : (
            <View style={{ width: 40, marginRight: 4 }} />
          )}

          <Pressable
            onPress={goNext}
            accessibilityRole="button"
            accessibilityLabel={isLast ? "Get started" : "Next"}
            style={({ pressed }) => ({
              minWidth: 140,
              paddingHorizontal: 20,
              height: 56,
              borderRadius: 18,
              backgroundColor: pressed
                ? "rgba(21,128,61,0.16)"
                : "rgba(21,128,61,0.10)",
              borderWidth: 1.5,
              borderColor: "#15803d",
              alignItems: "center",
              justifyContent: "center",
              opacity: pressed ? 0.9 : 1,
            })}
          >
            <RNText
              style={{
                fontFamily: FONT.bold,
                fontSize: 17,
                color: "#15803d",
              }}
            >
              {isLast ? "Get started" : "Next"}
            </RNText>
          </Pressable>

          {!isLast ? (
            <Pressable
              onPress={goNext}
              accessibilityRole="button"
              accessibilityLabel="Next"
              hitSlop={10}
              style={{
                width: 40,
                height: 56,
                alignItems: "center",
                justifyContent: "center",
                marginLeft: 4,
              }}
            >
              <ChevronRight size={24} color="#15803d" strokeWidth={2.4} />
            </Pressable>
          ) : (
            <View style={{ width: 40, marginLeft: 4 }} />
          )}
        </View>

        {!isLast ? (
          <RNText
            style={{
              marginTop: 12,
              textAlign: "center",
              fontFamily: FONT.medium,
              fontSize: 12,
              color: textMuted,
            }}
          >
            {page + 1} of {SLIDES.length}
          </RNText>
        ) : (
          <Pressable
            onPress={() => void finish()}
            accessibilityRole="button"
            accessibilityLabel="Skip to app"
            style={{ marginTop: 12, alignItems: "center", paddingVertical: 6 }}
          >
            <RNText
              style={{ fontFamily: FONT.medium, fontSize: 13, color: textMuted }}
            >
              Skip for now
            </RNText>
          </Pressable>
        )}
      </Animated.View>
    </View>
  );
}
