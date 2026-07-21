import { useFocusEffect } from "@react-navigation/native";
import { useRouter } from "expo-router";
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Salad,
  ShieldAlert,
  Sparkles,
} from "lucide-react-native";
import * as React from "react";
import {
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import {
  GreenHero,
  IconBadge,
  PageIntro,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import {
  buildMealPlan,
  daySeed,
  type MealIdea,
  type MealPlan,
} from "@/lib/meal-plan";
import { getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";

function MealIdeaCard({
  idea,
  expanded,
  onToggle,
  textPrimary,
  textMuted,
  border,
  inputBg,
}: {
  idea: MealIdea;
  expanded: boolean;
  onToggle: () => void;
  textPrimary: string;
  textMuted: string;
  border: string;
  inputBg: string;
}) {
  const recipe = idea.recipe;
  return (
    <View
      style={{
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: inputBg,
      }}
    >
      <RNText
        style={{
          color: textPrimary,
          fontSize: 15,
          fontWeight: "700",
        }}
      >
        {idea.name}
      </RNText>
      <RNText
        style={{
          color: textMuted,
          fontSize: 13,
          marginTop: 6,
          lineHeight: 18,
        }}
      >
        {idea.why}
      </RNText>

      {recipe ? (
        <>
          <Pressable
            onPress={onToggle}
            accessibilityRole="button"
            accessibilityLabel={expanded ? "Hide recipe" : "Show recipe"}
            style={{
              marginTop: 10,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: 10,
              backgroundColor: "rgba(34, 197, 94, 0.12)",
            }}
          >
            <RNText
              style={{
                color: THEME.primaryBright,
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              {expanded ? "Hide recipe" : "View recipe"} · {recipe.time} ·
              Serves {recipe.servings}
            </RNText>
            {expanded ? (
              <ChevronUp size={16} color={THEME.primaryBright} />
            ) : (
              <ChevronDown size={16} color={THEME.primaryBright} />
            )}
          </Pressable>

          {expanded ? (
            <View style={{ marginTop: 12, gap: 12 }}>
              <View>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 13,
                    fontWeight: "700",
                    marginBottom: 6,
                  }}
                >
                  Ingredients
                </RNText>
                {recipe.ingredients.map((ing) => (
                  <RNText
                    key={ing}
                    style={{
                      color: textMuted,
                      fontSize: 13,
                      lineHeight: 19,
                      marginBottom: 2,
                    }}
                  >
                    · {ing}
                  </RNText>
                ))}
              </View>
              <View>
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 13,
                    fontWeight: "700",
                    marginBottom: 6,
                  }}
                >
                  Steps
                </RNText>
                {recipe.steps.map((step, i) => (
                  <RNText
                    key={`${i}-${step.slice(0, 24)}`}
                    style={{
                      color: textMuted,
                      fontSize: 13,
                      lineHeight: 19,
                      marginBottom: 4,
                    }}
                  >
                    {i + 1}. {step}
                  </RNText>
                ))}
              </View>
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export default function MealPlanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border, inputBg } =
    useSurface(isDark);
  const [plan, setPlan] = React.useState<MealPlan | null>(null);
  const [dayBase, setDayBase] = React.useState(() => daySeed());
  const [variant, setVariant] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [expandedRecipe, setExpandedRecipe] = React.useState<string | null>(
    null,
  );

  const planSeed = dayBase + variant * 9973;

  const load = React.useCallback(async (seed: number) => {
    setLoading(true);
    const profile = await getHealthProfile();
    setPlan(buildMealPlan(profile, seed));
    setExpandedRecipe(null);
    setLoading(false);
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      const today = daySeed();
      if (today !== dayBase) {
        setDayBase(today);
        setVariant(0);
        void load(today);
        return;
      }
      void load(planSeed);
    }, [dayBase, load, planSeed]),
  );

  const refresh = () => {
    const next = variant + 1;
    setVariant(next);
    void load(dayBase + next * 9973);
  };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <AppHeader
        title="Eat plan"
        showBrandMark={false}
        showBack
        rightHref="/(tabs)/profile"
        rightLabel="Edit goals"
      />

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 16) + 24,
          gap: 14,
        }}
      >
        {!loading && !plan ? (
          <SurfaceCard isDark={isDark}>
            <RNText
              style={{ color: textPrimary, fontSize: 17, fontWeight: "700" }}
            >
              Add a goal first
            </RNText>
            <RNText
              style={{
                color: textMuted,
                fontSize: 14,
                marginTop: 8,
                lineHeight: 20,
              }}
            >
              Set a goal on your profile — weight loss, muscle gain, heart
              health, and more — and we’ll build a day of food ideas that also
              respect your allergies and diet.
            </RNText>
            <Pressable
              onPress={() => router.push("/(tabs)/profile")}
              style={{
                marginTop: 16,
                alignSelf: "flex-start",
                backgroundColor: THEME.primary,
                borderRadius: 14,
                paddingHorizontal: 16,
                paddingVertical: 12,
              }}
            >
              <RNText style={{ color: "#fff", fontWeight: "700" }}>
                Open profile
              </RNText>
            </Pressable>
          </SurfaceCard>
        ) : null}

        {plan ? (
          <>
            <PageIntro
              title={plan.title}
              subtitle={`Fresh each day · ${plan.dateLabel}. ${plan.focus}`}
            />

            <GreenHero isDark={isDark} icon={Salad} minHeight={120}>
              <RNText
                style={{ color: THEME.white, fontSize: 16, fontWeight: "700" }}
              >
                Today’s meals
              </RNText>
              <RNText
                style={{
                  color: "rgba(255,255,255,0.85)",
                  fontSize: 13,
                  marginTop: 6,
                  lineHeight: 18,
                }}
              >
                Rotates daily so you don’t get stuck in a rut.{" "}
                {plan.goals.join(" · ")}
              </RNText>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                accessibilityLabel="Shuffle meal ideas for today"
                style={{
                  marginTop: 14,
                  alignSelf: "flex-start",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                  backgroundColor: "rgba(255,255,255,0.18)",
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 12,
                }}
              >
                <RefreshCw size={14} color={THEME.white} />
                <RNText
                  style={{
                    color: THEME.white,
                    fontSize: 13,
                    fontWeight: "700",
                  }}
                >
                  Shuffle today
                </RNText>
              </Pressable>
            </GreenHero>

            {plan.avoids.length > 0 ? (
              <SurfaceCard isDark={isDark}>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                  }}
                >
                  <IconBadge icon={ShieldAlert} isDark={isDark} />
                  <View style={{ flex: 1 }}>
                    <RNText
                      style={{
                        color: textPrimary,
                        fontSize: 16,
                        fontWeight: "700",
                      }}
                    >
                      Your restrictions
                    </RNText>
                    <RNText
                      style={{ color: textMuted, fontSize: 13, marginTop: 2 }}
                    >
                      Factored into every suggestion
                    </RNText>
                  </View>
                </View>
                <View style={{ marginTop: 12, gap: 8 }}>
                  {plan.avoids.map((item) => (
                    <View
                      key={item}
                      style={{
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 12,
                        borderWidth: 1,
                        borderColor: border,
                        backgroundColor: inputBg,
                      }}
                    >
                      <RNText
                        style={{
                          color: textPrimary,
                          fontSize: 13,
                          fontWeight: "600",
                        }}
                      >
                        {item}
                      </RNText>
                    </View>
                  ))}
                </View>
              </SurfaceCard>
            ) : null}

            {plan.meals.map((section) => (
              <SurfaceCard key={section.slot} isDark={isDark}>
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 12,
                    fontWeight: "700",
                    textTransform: "uppercase",
                    letterSpacing: 0.6,
                  }}
                >
                  {section.label}
                </RNText>
                <View style={{ marginTop: 12, gap: 10 }}>
                  {section.ideas.map((idea) => (
                    <MealIdeaCard
                      key={idea.name}
                      idea={idea}
                      expanded={expandedRecipe === idea.name}
                      onToggle={() =>
                        setExpandedRecipe((cur) =>
                          cur === idea.name ? null : idea.name,
                        )
                      }
                      textPrimary={textPrimary}
                      textMuted={textMuted}
                      border={border}
                      inputBg={inputBg}
                    />
                  ))}
                </View>
              </SurfaceCard>
            ))}

            <SurfaceCard isDark={isDark}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                }}
              >
                <IconBadge icon={Sparkles} isDark={isDark} />
                <RNText
                  style={{
                    color: textPrimary,
                    fontSize: 16,
                    fontWeight: "700",
                  }}
                >
                  Tips for today
                </RNText>
              </View>
              <View style={{ marginTop: 12, gap: 10 }}>
                {plan.tips.map((tip) => (
                  <RNText
                    key={tip}
                    style={{
                      color: textMuted,
                      fontSize: 13,
                      lineHeight: 19,
                    }}
                  >
                    · {tip}
                  </RNText>
                ))}
              </View>
              <RNText
                style={{
                  color: textMuted,
                  fontSize: 11,
                  marginTop: 14,
                  lineHeight: 16,
                }}
              >
                Informational only — not medical advice. Adjust portions to your
                needs and clinician guidance.
              </RNText>
            </SurfaceCard>
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
