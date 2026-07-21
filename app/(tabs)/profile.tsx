import { AlertTriangle, Heart, Target, UserRound } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Pressable,
  Text as RNText,
  ScrollView,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppHeader } from "@/components/app-header";
import { CountryDropdown } from "@/components/country-dropdown";
import { ExpandableSection } from "@/components/expandable-section";
import { TagSection } from "@/components/tag-section";
import { Input } from "@/components/ui/input";
import {
  ActionTile,
  GreenHero,
  PageIntro,
  SectionHeader,
  SurfaceCard,
  useSurface,
} from "@/components/ui-surface";
import { COUNTRY_OPTIONS } from "@/data/countries";
import {
  ALLERGY_PRESETS,
  CONDITION_PRESETS,
  DIETARY_PRESETS,
  GOAL_PRESETS,
} from "@/data/profile-presets";
import {
  getHealthProfile,
  hasMinimumProfile,
  setHealthProfile,
} from "@/lib/storage";
import { THEME } from "@/lib/theme";
import type { ActivityLevel, AgeRange, HealthProfile } from "@/types/food";
import { EMPTY_HEALTH_PROFILE } from "@/types/food";

const AGE_OPTIONS: { value: AgeRange; label: string }[] = [
  { value: "under-18", label: "Under 18" },
  { value: "18-30", label: "18–30" },
  { value: "31-50", label: "31–50" },
  { value: "51-64", label: "51–64" },
  { value: "65-plus", label: "65+" },
];

const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentary" },
  { value: "light", label: "Light" },
  { value: "moderate", label: "Moderate" },
  { value: "active", label: "Active" },
  { value: "very-active", label: "Very active" },
];

function ChoiceChip({
  label,
  selected,
  onPress,
  isDark,
  textPrimary,
  border,
  inputBg,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  isDark: boolean;
  textPrimary: string;
  border: string;
  inputBg: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={{
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderColor: selected ? THEME.primary : border,
        backgroundColor: selected
          ? isDark
            ? "rgba(34,197,94,0.14)"
            : "rgba(21,128,61,0.1)"
          : inputBg,
      }}
    >
      <RNText
        style={{
          fontSize: 13,
          fontWeight: selected ? "700" : "500",
          color: selected ? THEME.primaryBright : textPrimary,
        }}
      >
        {label}
      </RNText>
    </Pressable>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const { pageBg, textPrimary, textMuted, border, inputBg } =
    useSurface(isDark);

  const [profile, setProfile] =
    React.useState<HealthProfile>(EMPTY_HEALTH_PROFILE);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;
    getHealthProfile().then((p) => {
      if (mounted && p) setProfile(p);
      if (mounted) setLoading(false);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await setHealthProfile(profile);
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const hasMinimum = hasMinimumProfile(profile);
  const essentialsCount =
    (profile.allergies?.length ?? 0) +
    (profile.conditions?.length ?? 0) +
    (profile.dietaryPreferences?.length ?? 0) +
    (profile.goals?.length ?? 0);

  if (loading) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: pageBg,
        }}
      >
        <ActivityIndicator size="large" color={THEME.primaryBright} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <AppHeader
        title="Profile"
        showBrandMark={false}
        rightIcon="settings"
        rightLabel="Open settings"
        rightHref="/(tabs)/settings"
      />

      <ScrollView
        style={{ flex: 1, backgroundColor: pageBg }}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 12) + 100,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <PageIntro
          title="Who are you feeding?"
          subtitle="Personalize scores and alerts for your body"
          isDark={isDark}
        />

        <GreenHero
          isDark={isDark}
          icon={UserRound}
          style={{ marginBottom: 12 }}
        >
          <View>
            <RNText
              style={{
                color: "rgba(255,255,255,0.85)",
                fontSize: 13,
                fontWeight: "600",
              }}
            >
              Health profile
            </RNText>
            <RNText
              style={{
                color: THEME.white,
                fontSize: 22,
                fontWeight: "800",
                marginTop: 6,
                letterSpacing: -0.4,
              }}
            >
              {hasMinimum
                ? "Ready for personalized insights"
                : "Add essentials to personalize"}
            </RNText>
            <RNText
              style={{
                color: "rgba(255,255,255,0.8)",
                fontSize: 13,
                marginTop: 6,
              }}
            >
              {essentialsCount > 0
                ? `${essentialsCount} preference${essentialsCount === 1 ? "" : "s"} set`
                : "Allergies, conditions, diet, or goals"}
            </RNText>
          </View>
        </GreenHero>

        <View style={{ flexDirection: "row", gap: 12, marginBottom: 20 }}>
          <ActionTile
            label={String(profile.allergies?.length ?? 0)}
            sub="Allergies"
            icon={AlertTriangle}
            isDark={isDark}
          />
          <ActionTile
            label={String(profile.conditions?.length ?? 0)}
            sub="Conditions"
            icon={Heart}
            isDark={isDark}
          />
          <ActionTile
            label={String(profile.goals?.length ?? 0)}
            sub="Goals"
            icon={Target}
            isDark={isDark}
          />
        </View>

        <SectionHeader title="Essentials" isDark={isDark} />

        <SurfaceCard isDark={isDark} style={{ marginBottom: 16, gap: 18 }}>
          <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}>
            Add allergies, conditions, preferences, or goals for personalized
            insights.
          </RNText>
          <TagSection
            label="Allergies"
            value={profile.allergies}
            onChange={(v) => setProfile((p) => ({ ...p, allergies: v }))}
            options={ALLERGY_PRESETS}
            isDark={isDark}
          />
          <TagSection
            label="Conditions"
            value={profile.conditions}
            onChange={(v) => setProfile((p) => ({ ...p, conditions: v }))}
            options={CONDITION_PRESETS}
            isDark={isDark}
          />
          <TagSection
            label="Dietary preferences"
            value={profile.dietaryPreferences}
            onChange={(v) =>
              setProfile((p) => ({ ...p, dietaryPreferences: v }))
            }
            options={DIETARY_PRESETS}
            isDark={isDark}
          />
          <TagSection
            label="Goals"
            value={profile.goals}
            onChange={(v) => setProfile((p) => ({ ...p, goals: v }))}
            options={GOAL_PRESETS}
            isDark={isDark}
          />
        </SurfaceCard>

        <SectionHeader title="Optional details" isDark={isDark} />

        <SurfaceCard isDark={isDark} style={{ marginBottom: 14, gap: 12 }}>
          <RNText style={{ color: textMuted, fontSize: 13, lineHeight: 18 }}>
            Extra context for more tailored advice. Skip if you prefer.
          </RNText>

          <ExpandableSection
            title="Medications"
            defaultOpen={false}
            isDark={isDark}
          >
            <TagSection
              label="Medications"
              value={profile.medications ?? []}
              onChange={(v) => setProfile((p) => ({ ...p, medications: v }))}
              placeholder="e.g. warfarin, statins, metformin, MAOI"
              optional
              isDark={isDark}
            />
          </ExpandableSection>

          <ExpandableSection
            title="Country or region"
            defaultOpen={false}
            isDark={isDark}
          >
            <View style={{ gap: 8 }}>
              <RNText style={{ color: textMuted, fontSize: 12 }}>
                We&apos;ll prioritize common brands for your area.
              </RNText>
              <CountryDropdown
                value={profile.countryCode}
                options={COUNTRY_OPTIONS}
                onSelect={(value) =>
                  setProfile((p) => ({ ...p, countryCode: value }))
                }
                isDark={isDark}
              />
            </View>
          </ExpandableSection>

          <ExpandableSection
            title="Age & activity"
            defaultOpen={false}
            isDark={isDark}
          >
            <View style={{ gap: 12 }}>
              <RNText style={{ color: textMuted, fontSize: 13 }}>
                Age range
              </RNText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {AGE_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.value}
                    label={opt.label}
                    selected={profile.ageRange === opt.value}
                    onPress={() =>
                      setProfile((p) => ({ ...p, ageRange: opt.value }))
                    }
                    isDark={isDark}
                    textPrimary={textPrimary}
                    border={border}
                    inputBg={inputBg}
                  />
                ))}
              </View>
              <RNText style={{ color: textMuted, fontSize: 13, marginTop: 4 }}>
                Activity level
              </RNText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {ACTIVITY_OPTIONS.map((opt) => (
                  <ChoiceChip
                    key={opt.value}
                    label={opt.label}
                    selected={profile.activityLevel === opt.value}
                    onPress={() =>
                      setProfile((p) => ({
                        ...p,
                        activityLevel: opt.value,
                      }))
                    }
                    isDark={isDark}
                    textPrimary={textPrimary}
                    border={border}
                    inputBg={inputBg}
                  />
                ))}
              </View>
            </View>
          </ExpandableSection>

          <ExpandableSection
            title="Daily nutrient targets"
            defaultOpen={false}
            isDark={isDark}
          >
            <View style={{ gap: 8 }}>
              <RNText style={{ color: textMuted, fontSize: 13 }}>
                Max sodium (mg/day)
              </RNText>
              <Input
                value={
                  profile.nutrientGoals?.sodiumMgMax != null
                    ? String(profile.nutrientGoals.sodiumMgMax)
                    : ""
                }
                onChangeText={(t) => {
                  const n = parseInt(t, 10);
                  setProfile((p) => ({
                    ...p,
                    nutrientGoals: {
                      ...p.nutrientGoals,
                      sodiumMgMax: Number.isFinite(n) ? n : undefined,
                    },
                  }));
                }}
                placeholder="e.g. 2300"
                keyboardType="number-pad"
              />
              <RNText style={{ color: textMuted, fontSize: 13, marginTop: 8 }}>
                Max sugar (g/day)
              </RNText>
              <Input
                value={
                  profile.nutrientGoals?.sugarGMax != null
                    ? String(profile.nutrientGoals.sugarGMax)
                    : ""
                }
                onChangeText={(t) => {
                  const n = parseInt(t, 10);
                  setProfile((p) => ({
                    ...p,
                    nutrientGoals: {
                      ...p.nutrientGoals,
                      sugarGMax: Number.isFinite(n) ? n : undefined,
                    },
                  }));
                }}
                placeholder="e.g. 50"
                keyboardType="number-pad"
              />
            </View>
          </ExpandableSection>
        </SurfaceCard>

        <RNText
          style={{
            color: textMuted,
            fontSize: 13,
            textAlign: "center",
            marginBottom: 8,
          }}
        >
          {saved
            ? "Your profile was saved."
            : hasMinimum
              ? "Essentials look good. Tap Save when you make changes."
              : "Add at least one allergy, condition, or goal, then save."}
        </RNText>
      </ScrollView>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12) + 4,
          backgroundColor: pageBg,
          borderTopWidth: 1,
          borderTopColor: border,
        }}
      >
        <Pressable
          onPress={() => void handleSave()}
          disabled={saving}
          accessibilityRole="button"
          accessibilityLabel={saved ? "Profile saved" : "Save profile"}
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: THEME.primary,
            borderRadius: 16,
            paddingVertical: 16,
            opacity: saving ? 0.7 : 1,
            shadowColor: THEME.primary,
            shadowOffset: { width: 0, height: 4 },
            shadowOpacity: 0.25,
            shadowRadius: 8,
            elevation: 4,
          }}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <RNText
              style={{
                color: THEME.white,
                fontSize: 17,
                fontWeight: "700",
              }}
            >
              {saved ? "Saved" : "Save profile"}
            </RNText>
          )}
        </Pressable>
      </View>
    </View>
  );
}
