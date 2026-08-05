import { requireOptionalNativeModule } from "expo-modules-core";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Camera,
  ImageIcon,
  Plus,
  Search,
  Trash2,
  UtensilsCrossed,
  Zap,
} from "lucide-react-native";
import * as React from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AiThirdPartyConsentPanel } from "@/components/ai-third-party-consent-panel";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import { Button } from "@/components/ui/button.native";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useSurface } from "@/components/ui-surface";
import {
  getAiThirdPartySharingConsent,
  setAiThirdPartySharingConsent,
} from "@/lib/ai-third-party-consent";
import { confidenceColor, confidenceLabel } from "@/lib/confidence-label";
import {
  computeMealScore,
  defaultPortionForFood,
  getMergedMealProduct,
  looksLikeBeverage,
  type MealItem,
  parsePortionToGrams,
} from "@/lib/meal-score";
import {
  isFoodRecognitionAvailable,
  ratioToPortionString,
  recognizeMealFromImage,
} from "@/lib/recognize-food";
import { productFromRecognizedIngredient } from "@/lib/recognized-ingredient-product";
import { addToScanHistory, getHealthProfile } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import { lockColorSchemeWhile } from "@/lib/theme-preference";
import { resolveBase64ForVision } from "@/lib/vision-image";
import type { CookingMethod, ScanResult } from "@/types/food";

const PORTION_PLACEHOLDER = "e.g. 100g, 1 cup, 1 serving";

const ANALYZING_HINTS = [
  "Reading your photo…",
  "Finding foods in the picture…",
  "Naming the meal and ingredients…",
  "Estimating portions…",
] as const;

type ImagePickerModule = typeof import("expo-image-picker");
let imagePickerModule: ImagePickerModule | null | undefined;
async function getImagePicker(): Promise<ImagePickerModule | null> {
  if (imagePickerModule !== undefined) return imagePickerModule;
  try {
    const native = requireOptionalNativeModule("ExponentImagePicker");
    if (!native) {
      imagePickerModule = null;
      return null;
    }
    imagePickerModule = (await import(
      "expo-image-picker"
    )) as ImagePickerModule;
    return imagePickerModule;
  } catch {
    imagePickerModule = null;
    return null;
  }
}

interface FoodEntry {
  id: string;
  name: string;
  portion: string;
  /** AI similarity confidence 0–100 */
  confidence?: number;
  /** Whether this item is primarily a liquid drink */
  isDrink?: boolean;
  /** Whether this food is blended/mixed with others */
  isBlended?: boolean;
  /** AI-estimated portion ratio 0–1 */
  portionRatio?: number;
  /** Informational/future-only metadata inferred by vision; not shown or scored. */
  cookingMethod?: CookingMethod;
}

type Step = "capture" | "preview" | "analyzing" | "review" | "calculating";

function ConfidenceBadge({ confidence }: { confidence: number }) {
  const color = confidenceColor(confidence);
  const label = confidenceLabel(confidence);
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: color + "22", borderColor: color + "55" },
      ]}
    >
      <View style={[styles.badgeDot, { backgroundColor: color }]} />
      <Text style={[styles.badgeText, { color }]}>
        {confidence}% · {label}
      </Text>
    </View>
  );
}

export default function PhotoScreen() {
  const router = useRouter();
  const [step, setStep] = React.useState<Step>("capture");
  const [imageUri, setImageUri] = React.useState<string | null>(null);
  const [imageBase64, setImageBase64] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [capturing, setCapturing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const mountedRef = React.useRef(true);
  const [foods, setFoods] = React.useState<FoodEntry[]>([]);
  /** Overarching meal label (e.g. "Pasta with tomato sauce") — editable on confirm step */
  const [dishSummary, setDishSummary] = React.useState("");
  const [isBlendedMeal, setIsBlendedMeal] = React.useState(false);
  /** Cycles on the full-screen analyzing step so the wait feels intentional. */
  const [analyzingHintIndex, setAnalyzingHintIndex] = React.useState(0);
  /** From image picker; used when reading the file URI fails (common after crop). */
  const [pendingPickerBase64, setPendingPickerBase64] = React.useState<
    string | null
  >(null);
  const visionEnabled = isFoodRecognitionAvailable();
  const recognitionGen = React.useRef(0);
  const pendingAfterVisionConsent = React.useRef<(() => void) | null>(null);
  const [visionConsentOpen, setVisionConsentOpen] = React.useState(false);
  const [visionConsentBusy, setVisionConsentBusy] = React.useState(false);

  const runAfterVisionConsent = React.useCallback(
    (fn: () => void) => {
      void (async () => {
        try {
          if (!visionEnabled) {
            fn();
            return;
          }
          if (await getAiThirdPartySharingConsent()) {
            fn();
            return;
          }
          pendingAfterVisionConsent.current = fn;
          setVisionConsentOpen(true);
        } catch {
          if (mountedRef.current) {
            setError(
              "Could not check photo-analysis consent. Retry or enter ingredients manually.",
            );
          }
        }
      })();
    },
    [visionEnabled],
  );

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  React.useEffect(() => {
    if (step !== "analyzing") return;
    setAnalyzingHintIndex(0);
    const t = setInterval(() => {
      setAnalyzingHintIndex((i) => (i + 1) % ANALYZING_HINTS.length);
    }, 2400);
    return () => clearInterval(t);
  }, [step]);

  React.useEffect(() => {
    const lock = lockColorSchemeWhile(visionConsentOpen);
    return () => lock.dispose();
  }, [visionConsentOpen]);

  const isDark = useColorScheme() === "dark";
  const insets = useSafeAreaInsets();
  const surface = useSurface(isDark);
  const bgColor = isDark ? THEME.darkBg : THEME.bgLightTop;
  const cardBg = surface.cardBg;
  const borderColor = surface.border;
  const textColor = surface.textPrimary;
  const inputBg = surface.inputBg;

  // ── AI recognition ───────────────────────────────────────────────────────────

  const runRecognition = React.useCallback(
    async (base64: string, operationGen?: number) => {
      const gen = operationGen ?? ++recognitionGen.current;
      setLoading(true);
      setError(null);
      try {
        const {
          dishSummary: summary,
          foods: recognized,
          visionError,
        } = await recognizeMealFromImage(base64);
        if (!mountedRef.current || gen !== recognitionGen.current) return;
        const summaryText = summary?.trim() ?? "";
        setDishSummary(summaryText);
        if (recognized.length > 0) {
          if (visionError && __DEV__) {
            console.warn("[photo] vision:", visionError);
          }
          const blended = recognized.some((f) => f.isBlended);
          const allDrinks = recognized.every((f) => f.isDrink);
          const totalAmount = allDrinks ? 400 : 400;
          setIsBlendedMeal(blended);
          setFoods(
            recognized.map((f, i) => ({
              id: `food-${Date.now()}-${i}`,
              name: f.name,
              portion: ratioToPortionString(
                f.portionRatio,
                f.isDrink,
                totalAmount,
              ),
              confidence: f.confidence,
              isDrink: f.isDrink,
              isBlended: f.isBlended,
              portionRatio: f.portionRatio,
              cookingMethod: f.cookingMethod,
            })),
          );
          setStep("review");
        } else {
          setIsBlendedMeal(false);
          setFoods([
            { id: `food-${Date.now()}`, name: "", portion: "1 serving" },
          ]);
          setStep("review");
          const baseMsg = summaryText
            ? "Meal name only — add ingredients below or Re-analyze."
            : "No ingredients detected. Add below or Re-analyze.";
          setError(visionError ? `${baseMsg} ${visionError}` : baseMsg);
        }
      } catch {
        if (mountedRef.current && gen === recognitionGen.current) {
          setDishSummary("");
          setFoods([
            { id: `food-${Date.now()}`, name: "", portion: "1 serving" },
          ]);
          setStep("review");
          setError("Scan failed. Add foods manually or try Re-analyze.");
        }
      } finally {
        if (mountedRef.current && gen === recognitionGen.current)
          setLoading(false);
      }
    },
    [],
  );

  const startAiAnalysis = React.useCallback(
    async (uriOverride?: string, pickerBase64Override?: string | null) => {
      const uri = uriOverride ?? imageUri;
      const pickerB64 =
        pickerBase64Override !== undefined
          ? pickerBase64Override
          : pendingPickerBase64;
      if (!uri) {
        setLoading(false);
        setStep("capture");
        setError("No photo is available. Take a photo or choose one to retry.");
        return;
      }
      const gen = ++recognitionGen.current;
      setLoading(true);
      setStep("analyzing");
      setError(null);
      const resolved = await resolveBase64ForVision(uri, pickerB64);
      if (!mountedRef.current || gen !== recognitionGen.current) return;
      setFoods([]);
      setDishSummary("");
      setIsBlendedMeal(false);
      if (!resolved.ok) {
        setLoading(false);
        setImageBase64(null);
        setStep("preview");
        setError(
          "Could not prepare this photo for analysis. Retry, choose another photo, or enter ingredients manually.",
        );
        return;
      }
      setImageUri(resolved.uri);
      setImageBase64(resolved.base64);
      void runRecognition(resolved.base64, gen);
    },
    [imageUri, pendingPickerBase64, runRecognition],
  );

  // ── Image capture → preview (vision) or review (manual) ─────────────────────

  const handlePickedAsset = React.useCallback(
    (uri: string, pickerBase64: string | null) => {
      setImageUri(uri);
      setError(null);
      setFoods([]);
      setDishSummary("");
      setIsBlendedMeal(false);
      if (visionEnabled) {
        const b64 = pickerBase64?.trim() || null;
        setPendingPickerBase64(b64);
        setImageBase64(null);
        // Show the photo while consent (if needed) resolves; analysis starts
        // automatically instead of waiting for a manual submit.
        setStep("preview");
        runAfterVisionConsent(() => void startAiAnalysis(uri, b64));
        return;
      }
      setPendingPickerBase64(null);
      setImageBase64(null);
      setStep("review");
      setFoods([{ id: `food-${Date.now()}`, name: "", portion: "1 serving" }]);
    },
    [visionEnabled, runAfterVisionConsent, startAiAnalysis],
  );

  const retakeFromPreview = React.useCallback(() => {
    recognitionGen.current += 1;
    setImageUri(null);
    setPendingPickerBase64(null);
    setImageBase64(null);
    setStep("capture");
    setError(null);
  }, []);

  const continueWithManualEntry = React.useCallback(() => {
    recognitionGen.current += 1;
    pendingAfterVisionConsent.current = null;
    setVisionConsentOpen(false);
    setLoading(false);
    setImageBase64(null);
    setDishSummary("");
    setIsBlendedMeal(false);
    setFoods([{ id: `food-${Date.now()}`, name: "", portion: "1 serving" }]);
    setStep("review");
    setError(null);
  }, []);

  const takePhoto = React.useCallback(async () => {
    if (capturing || loading) {
      setError("Please wait for the current photo action to finish.");
      return;
    }
    const ImagePicker = await getImagePicker();
    if (!ImagePicker) {
      setError(
        "Camera is not available. Rebuild the app with expo run:ios after installing native modules.",
      );
      return;
    }
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setError(
        "Camera permission is required. Enable it in Settings to take photos.",
      );
      return;
    }
    setError(null);
    setCapturing(true);
    try {
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.85,
        base64: true,
      });
      if (!mountedRef.current) return;
      if (!result.canceled && result.assets[0]) {
        handlePickedAsset(
          result.assets[0].uri,
          result.assets[0].base64 ?? null,
        );
      }
    } catch {
      if (mountedRef.current) {
        setError("Could not take picture. Please try again.");
      }
    } finally {
      if (mountedRef.current) setCapturing(false);
    }
  }, [capturing, loading, handlePickedAsset]);

  const pickImage = React.useCallback(async () => {
    if (loading || capturing) {
      setError("Please wait for the current photo action to finish.");
      return;
    }
    const ImagePicker = await getImagePicker();
    if (!ImagePicker) {
      setError(
        "Photo library is not available. Rebuild the app with expo run:ios.",
      );
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError("Photo library permission is required. Enable it in Settings.");
      return;
    }
    setError(null);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 0.85,
        base64: true,
      });
      if (!mountedRef.current) return;
      if (!result.canceled && result.assets[0]) {
        handlePickedAsset(
          result.assets[0].uri,
          result.assets[0].base64 ?? null,
        );
      }
    } catch {
      if (mountedRef.current) {
        setError("Could not select image. Please try again.");
      }
    }
  }, [capturing, loading, handlePickedAsset]);

  const reAnalyze = () => {
    if (!imageBase64) {
      runAfterVisionConsent(() => void startAiAnalysis());
      return;
    }
    runAfterVisionConsent(() => {
      setAnalyzingHintIndex(0);
      setStep("analyzing");
      runRecognition(imageBase64);
    });
  };

  const cancelAnalyzing = () => {
    recognitionGen.current += 1;
    setLoading(false);
    setError(null);
    if (imageUri && visionEnabled) {
      setStep("preview");
    } else {
      setStep("capture");
      setImageUri(null);
      setPendingPickerBase64(null);
      setImageBase64(null);
      setFoods([]);
      setDishSummary("");
    }
  };

  // ── Food entry editing ──────────────────────────────────────────────────────

  const addFood = () => {
    setFoods((prev) => [
      ...prev,
      { id: `food-${Date.now()}`, name: "", portion: "1 serving" },
    ]);
  };

  const removeFood = (id: string) => {
    setFoods((prev) => prev.filter((f) => f.id !== id));
  };

  const updateFood = (id: string, patch: Partial<FoodEntry>) => {
    setFoods((prev) => prev.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  };

  // ── Score calculation ───────────────────────────────────────────────────────

  const calculateMealScore = async () => {
    const valid = foods.filter((f) => f.name.trim());
    if (valid.length === 0) {
      setError("Add at least one food with a name.");
      return;
    }
    setStep("calculating");
    setLoading(true);
    setError(null);
    try {
      const mealItems: MealItem[] = [];
      for (const f of valid) {
        const product = productFromRecognizedIngredient(f.name.trim(), {
          isDrink: f.isDrink,
        });
        const grams = parsePortionToGrams(f.portion) ?? 100;
        mealItems.push({
          product,
          portionGrams: grams,
          confidence: f.confidence,
          isBlended: f.isBlended ?? isBlendedMeal,
        });
      }

      const profile = await getHealthProfile();
      const analysis = computeMealScore(mealItems, profile);
      const merged = getMergedMealProduct(mealItems);

      const scanResult: ScanResult = {
        id: `meal-${Date.now()}`,
        timestamp: Date.now(),
        source: "photo",
        product: merged,
        healthRisks: analysis.healthRisks,
        analysis,
        mealDishSummary: dishSummary.trim() || undefined,
        mealIngredients: valid.map((f) => ({
          name: f.name.trim(),
          portion: f.portion,
          ...(f.confidence != null ? { confidence: f.confidence } : {}),
          ...(f.cookingMethod ? { cookingMethod: f.cookingMethod } : {}),
        })),
        mealPhotoUri: imageUri ?? undefined,
      };
      await addToScanHistory(scanResult);
      router.replace(`/results/${scanResult.id}`);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
      setStep("review");
    }
  };

  const canCalculate = foods.some((f) => f.name.trim()) && !loading;

  // ── Render steps ────────────────────────────────────────────────────────────

  const renderCaptureStep = () => (
    <>
      <Text
        style={{
          color: THEME.mutedGrey,
          fontSize: 14,
          marginBottom: 14,
        }}
      >
        Snap a photo and AI identifies the meal for you
      </Text>

      {/* Primary: camera → auto-analyze → confirm */}
      {capturing ? (
        <View style={{ marginBottom: 12 }}>
          <SproutHeroLoader height={140} size={56} label="Opening camera…" />
        </View>
      ) : (
        <Pressable
          onPress={takePhoto}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Scan food with the camera"
          style={{
            borderRadius: 24,
            backgroundColor: THEME.primary,
            padding: 18,
            minHeight: 140,
            justifyContent: "space-between",
            overflow: "hidden",
            shadowColor: THEME.primary,
            shadowOffset: { width: 0, height: 8 },
            shadowOpacity: isDark ? 0.4 : 0.3,
            shadowRadius: 16,
            elevation: 8,
            opacity: loading ? 0.7 : 1,
            marginBottom: 12,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              right: -40,
              top: -40,
              width: 160,
              height: 160,
              borderRadius: 80,
              backgroundColor: "rgba(255,255,255,0.08)",
            }}
          />
          <View
            pointerEvents="none"
            style={{
              position: "absolute",
              right: 30,
              bottom: -60,
              width: 120,
              height: 120,
              borderRadius: 60,
              backgroundColor: "rgba(255,255,255,0.06)",
            }}
          />
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 16,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "rgba(255,255,255,0.18)",
            }}
          >
            <Camera size={28} color={THEME.white} strokeWidth={2.3} />
          </View>
          <View>
            <Text
              style={{
                color: THEME.white,
                fontSize: 22,
                fontWeight: "800",
                letterSpacing: -0.4,
              }}
            >
              Scan food
            </Text>
            <Text
              style={{
                color: "rgba(255,255,255,0.85)",
                fontSize: 14,
                marginTop: 3,
              }}
            >
              Take a picture of your meal
            </Text>
          </View>
        </Pressable>
      )}

      <View style={{ flexDirection: "row", gap: 12 }}>
        {/* Secondary: Choose from Library */}
        <Pressable
          onPress={pickImage}
          disabled={capturing || loading}
          accessibilityRole="button"
          accessibilityLabel="Choose a photo from your library"
          style={{
            flex: 1,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: isDark ? "#243328" : THEME.borderLight,
            backgroundColor: isDark ? "#121a14" : "#ffffff",
            padding: 14,
            minHeight: 112,
            justifyContent: "space-between",
            opacity: capturing || loading ? 0.6 : 1,
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark
                ? "rgba(34,197,94,0.16)"
                : "rgba(21,128,61,0.1)",
            }}
          >
            <ImageIcon
              size={20}
              color={THEME.primaryBright}
              strokeWidth={2.2}
            />
          </View>
          <View>
            <Text
              style={{ color: textColor, fontSize: 15, fontWeight: "700" }}
              numberOfLines={1}
            >
              Library
            </Text>
            <Text
              style={{ color: THEME.mutedGrey, fontSize: 11.5, marginTop: 2 }}
              numberOfLines={1}
            >
              Pick an existing photo
            </Text>
          </View>
        </Pressable>

        {/* Tertiary: Search by name (no photo) */}
        <Pressable
          onPress={() => {
            setError(null);
            setImageUri(null);
            setPendingPickerBase64(null);
            setImageBase64(null);
            setDishSummary("");
            setFoods([{ id: `food-${Date.now()}`, name: "", portion: "" }]);
            setStep("review");
          }}
          accessibilityRole="button"
          accessibilityLabel="Search by food name instead"
          style={{
            flex: 1,
            borderRadius: 20,
            borderWidth: 1,
            borderColor: isDark ? "#243328" : THEME.borderLight,
            backgroundColor: isDark ? "#121a14" : "#ffffff",
            padding: 14,
            minHeight: 112,
            justifyContent: "space-between",
          }}
        >
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 13,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark
                ? "rgba(34,197,94,0.16)"
                : "rgba(21,128,61,0.1)",
            }}
          >
            <Search size={20} color={THEME.primaryBright} strokeWidth={2.2} />
          </View>
          <View>
            <Text
              style={{ color: textColor, fontSize: 15, fontWeight: "700" }}
              numberOfLines={1}
            >
              Search
            </Text>
            <Text
              style={{ color: THEME.mutedGrey, fontSize: 11.5, marginTop: 2 }}
              numberOfLines={1}
            >
              Type the food name
            </Text>
          </View>
        </Pressable>
      </View>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </>
  );

  /** Fallback when auto-analysis was interrupted (consent declined or error). */
  const renderPreviewStep = () => (
    <>
      <Text
        style={[
          styles.subheading,
          { color: THEME.mutedGrey, marginBottom: 16 },
        ]}
      >
        Analyze to identify the meal and its ingredients — you can edit them
        before scoring.
      </Text>
      {imageUri ? (
        <View
          style={[
            styles.photoPreview,
            { backgroundColor: cardBg, borderColor, marginBottom: 20 },
          ]}
        >
          <Image
            source={{ uri: imageUri }}
            style={styles.photoImage}
            resizeMode="cover"
          />
        </View>
      ) : null}
      {error ? (
        <Text style={[styles.errorText, { marginBottom: 12 }]}>{error}</Text>
      ) : null}
      <Pressable
        onPress={() => runAfterVisionConsent(() => void startAiAnalysis())}
        accessibilityRole="button"
        accessibilityLabel="Analyze meal"
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: THEME.primary,
          paddingVertical: 18,
          paddingHorizontal: 24,
          borderRadius: 16,
          shadowColor: THEME.primary,
          shadowOffset: { width: 0, height: 4 },
          shadowOpacity: 0.25,
          shadowRadius: 8,
          elevation: 4,
        }}
      >
        <UtensilsCrossed size={22} color="#fff" style={{ marginRight: 10 }} />
        <Text style={styles.takePhotoLabel}>Analyze meal</Text>
      </Pressable>
      <Pressable
        onPress={retakeFromPreview}
        accessibilityRole="button"
        accessibilityLabel="Retake or choose another photo"
        style={[styles.retakeBtn, { borderColor }]}
      >
        <Camera size={18} color={THEME.primary} style={{ marginRight: 8 }} />
        <Text style={{ color: THEME.primary, fontSize: 16, fontWeight: "500" }}>
          Retake / choose another
        </Text>
      </Pressable>
      <Pressable
        onPress={continueWithManualEntry}
        accessibilityRole="button"
        accessibilityLabel="Enter meal ingredients manually"
        style={styles.manualEntryBtn}
      >
        <Plus size={18} color={THEME.primary} style={{ marginRight: 8 }} />
        <Text style={{ color: THEME.primary, fontSize: 16, fontWeight: "600" }}>
          Enter ingredients manually
        </Text>
      </Pressable>
    </>
  );

  /** Full-screen loading: photo decode + vision API — stays up until results are applied. */
  const renderAnalyzingScreen = () => {
    const hint = ANALYZING_HINTS[analyzingHintIndex % ANALYZING_HINTS.length];
    return (
      <View
        style={[
          styles.analyzingRoot,
          {
            backgroundColor: bgColor,
            paddingTop: insets.top + 20,
            paddingBottom: insets.bottom + 28,
          },
        ]}
      >
        <Text style={[styles.analyzingScreenTitle, { color: textColor }]}>
          Analyzing your meal
        </Text>
        <Text
          style={[styles.analyzingScreenKicker, { color: THEME.mutedGrey }]}
        >
          Matching your plate to typical meals and ingredients
        </Text>

        {imageUri ? (
          <View style={[styles.analyzingPhotoCard, { borderColor }]}>
            <Image
              source={{ uri: imageUri }}
              style={styles.analyzingPhotoImage}
              resizeMode="cover"
            />
            <View style={styles.analyzingPhotoOverlay}>
              <SproutHeroLoader height={110} size={64} />
            </View>
          </View>
        ) : (
          <View style={{ width: "100%", maxWidth: 340 }}>
            <SproutHeroLoader height={140} size={64} />
          </View>
        )}

        <Text style={[styles.analyzingHintLine, { color: textColor }]}>
          {hint}
        </Text>
        <Text style={[styles.analyzingSubtitle, { color: THEME.mutedGrey }]}>
          Next you&apos;ll confirm it&apos;s correct, remove anything wrong, and
          add what we missed.
        </Text>

        <Button
          variant="ghost"
          style={styles.analyzingCancel}
          onPress={cancelAnalyzing}
        >
          <Text style={{ color: THEME.mutedGrey }}>Cancel</Text>
        </Button>
      </View>
    );
  };

  /** Edit AI-filled meal + ingredients → composite score */
  const renderReviewStep = () => {
    const hasBlend = isBlendedMeal || foods.some((f) => f.isBlended);
    const isMultiItem = foods.length > 1;
    return (
      <>
        {imageUri && (
          <View
            style={[
              styles.photoPreview,
              { backgroundColor: cardBg, borderColor },
            ]}
          >
            <Image
              source={{ uri: imageUri }}
              style={styles.photoImage}
              resizeMode="cover"
            />
          </View>
        )}

        {!visionEnabled ? (
          <View
            style={[
              styles.visionConfigBanner,
              {
                backgroundColor: isDark ? "#3f2a1a" : "#fff7ed",
                borderColor: isDark ? "#92400e" : "#fdba74",
              },
            ]}
          >
            <Text
              style={{
                color: isDark ? "#fed7aa" : "#9a3412",
                fontSize: 13,
                lineHeight: 19,
              }}
            >
              Photo AI isn’t configured in this build. Run{" "}
              <Text style={{ fontWeight: "700" }}>pnpm env:sync</Text> then{" "}
              <Text style={{ fontWeight: "700" }}>pnpm start:clear</Text> (or{" "}
              <Text style={{ fontWeight: "700" }}>
                pnpm start:doppler:clear
              </Text>
              ). You can still confirm the meal manually below.
            </Text>
          </View>
        ) : null}

        <Text style={[styles.sectionTitle, { color: textColor }]}>
          Confirm your meal
        </Text>
        <Text
          style={{
            color: THEME.mutedGrey,
            fontSize: 13,
            marginBottom: 14,
            lineHeight: 19,
          }}
        >
          Is this right? Remove what you didn&apos;t use, add anything we
          missed, then get your score.
        </Text>

        {(hasBlend || isMultiItem) && (
          <View
            style={[
              styles.blendBanner,
              {
                backgroundColor: isDark ? "#1a2e1a" : "#f0fdf4",
                borderColor: "#16a34a44",
              },
            ]}
          >
            <Zap size={15} color="#16a34a" style={{ marginRight: 6 }} />
            <Text style={{ color: "#16a34a", fontSize: 13, flex: 1 }}>
              {hasBlend
                ? "Score blends listed ingredients by portion."
                : "Score weights each row by portion."}
            </Text>
          </View>
        )}

        <View
          style={[styles.mealCard, { backgroundColor: cardBg, borderColor }]}
        >
          <Text
            style={{
              color: surface.textMuted,
              fontSize: 12,
              marginBottom: 6,
              fontWeight: "600",
            }}
          >
            Meal
          </Text>
          <Input
            value={dishSummary}
            onChangeText={setDishSummary}
            placeholder="Meal name"
            editable={!loading}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            className="h-auto native:h-auto"
            style={[
              styles.input,
              styles.mealNameInput,
              {
                borderColor,
                backgroundColor: inputBg,
                color: textColor,
              },
            ]}
            placeholderTextColor={surface.textMuted}
          />
        </View>

        {visionEnabled && imageBase64 ? (
          <Pressable
            onPress={reAnalyze}
            style={({ pressed }) => [
              styles.addBtn,
              {
                borderStyle: "solid",
                marginBottom: 8,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <UtensilsCrossed size={16} color={THEME.primary} />
            <Text
              style={{ color: THEME.primary, fontSize: 14, fontWeight: "600" }}
            >
              Re-analyze photo
            </Text>
          </Pressable>
        ) : null}

        <Text style={[styles.ingredientsSectionTitle, { color: textColor }]}>
          Ingredients
        </Text>
        <Text
          style={{ color: THEME.mutedGrey, fontSize: 12, marginBottom: 10 }}
        >
          Trash a row to remove · edit portions · Add ingredient for anything
          extra.
        </Text>

        {foods.length === 0 ? (
          <Text
            style={{ color: THEME.mutedGrey, fontSize: 13, marginBottom: 12 }}
          >
            No ingredients yet — tap &quot;Add ingredient&quot; below.
          </Text>
        ) : null}

        {foods.map((f) => (
          <View
            key={f.id}
            style={[
              styles.ingredientBlock,
              { backgroundColor: cardBg, borderColor },
            ]}
          >
            <View style={styles.ingredientNameRow}>
              <View style={styles.ingredientNameWrap}>
                <Input
                  value={f.name}
                  onChangeText={(text) => {
                    const isDrinkGuess = looksLikeBeverage(text);
                    const newPortion =
                      f.portion === ""
                        ? defaultPortionForFood(text)
                        : f.portion;
                    updateFood(f.id, {
                      name: text,
                      isDrink: isDrinkGuess,
                      portion: newPortion,
                    });
                  }}
                  placeholder="Ingredient name"
                  editable={!loading}
                  className="h-11 native:h-11"
                  style={[
                    styles.input,
                    styles.ingredientNameInput,
                    {
                      borderColor,
                      backgroundColor: inputBg,
                      color: textColor,
                    },
                  ]}
                  placeholderTextColor={surface.textMuted}
                />
              </View>
              <Pressable
                onPress={() => removeFood(f.id)}
                style={[
                  styles.trashBesideName,
                  { backgroundColor: inputBg, borderColor },
                ]}
                hitSlop={10}
                accessibilityLabel="Remove ingredient"
              >
                <Trash2 size={18} color={surface.textMuted} />
              </Pressable>
            </View>
            <View style={styles.badgeRow}>
              {f.isDrink && (
                <View
                  style={[
                    styles.drinkTag,
                    {
                      backgroundColor: isDark
                        ? "rgba(34,197,94,0.15)"
                        : THEME.bgLightTop,
                      borderColor: isDark ? "#166534" : THEME.borderLight,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: THEME.primary,
                      fontSize: 11,
                      fontWeight: "600",
                    }}
                  >
                    DRINK
                  </Text>
                </View>
              )}
              {f.confidence !== undefined && (
                <ConfidenceBadge confidence={f.confidence} />
              )}
            </View>
            <Input
              value={f.portion}
              onChangeText={(text) => updateFood(f.id, { portion: text })}
              placeholder={
                f.isDrink ? "e.g. 250ml, 1 can, 1 glass" : PORTION_PLACEHOLDER
              }
              editable={!loading}
              className="h-11 native:h-11"
              style={[
                styles.input,
                styles.portionInput,
                {
                  borderColor,
                  backgroundColor: inputBg,
                  color: textColor,
                },
              ]}
              placeholderTextColor={surface.textMuted}
            />
          </View>
        ))}

        <Pressable
          onPress={addFood}
          style={({ pressed }) => [
            styles.addBtn,
            { borderColor, opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Plus size={18} color={THEME.primary} />
          <Text
            style={{ color: THEME.primary, fontSize: 15, fontWeight: "600" }}
          >
            Add ingredient
          </Text>
        </Pressable>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
      </>
    );
  };

  const renderCalculatingStep = () => (
    <View style={styles.centred}>
      {imageUri && (
        <View
          style={[
            styles.photoPreview,
            { backgroundColor: cardBg, borderColor },
          ]}
        >
          <Image
            source={{ uri: imageUri }}
            style={styles.photoImage}
            resizeMode="cover"
          />
        </View>
      )}
      <View style={{ width: "100%", maxWidth: 340, marginTop: 20 }}>
        <SproutHeroLoader
          height={120}
          size={56}
          label="Computing comparison score…"
        />
      </View>
      <Text
        style={{
          color: THEME.mutedGrey,
          fontSize: 13,
          textAlign: "center",
          marginTop: 12,
        }}
      >
        Estimating from your ingredients · blending portions · analysing
        nutrition
      </Text>
    </View>
  );

  const visionConsentModal = (
    <Modal
      visible={visionConsentOpen}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        pendingAfterVisionConsent.current = null;
        setVisionConsentOpen(false);
        setError(
          "Photo analysis was not started. Retry analysis or enter ingredients manually.",
        );
      }}
    >
      <View
        style={{ flex: 1, backgroundColor: bgColor, paddingTop: insets.top }}
      >
        <AiThirdPartyConsentPanel
          variant="meal_vision"
          isDark={isDark}
          busy={visionConsentBusy}
          onDecline={() => {
            pendingAfterVisionConsent.current = null;
            setVisionConsentOpen(false);
            setError(
              "Photo analysis needs consent. You can retry or enter ingredients manually.",
            );
          }}
          onAgree={async () => {
            setVisionConsentBusy(true);
            try {
              await setAiThirdPartySharingConsent(true);
              setVisionConsentOpen(false);
              const next = pendingAfterVisionConsent.current;
              pendingAfterVisionConsent.current = null;
              next?.();
            } catch {
              pendingAfterVisionConsent.current = null;
              setVisionConsentOpen(false);
              setError(
                "Could not save photo-analysis consent. Retry or enter ingredients manually.",
              );
            } finally {
              setVisionConsentBusy(false);
            }
          }}
        />
      </View>
    </Modal>
  );

  if (step === "analyzing") {
    return (
      <>
        <View style={[styles.container, { backgroundColor: bgColor }]}>
          {renderAnalyzingScreen()}
        </View>
        {visionConsentModal}
      </>
    );
  }

  return (
    <>
      <View style={[styles.container, { backgroundColor: bgColor }]}>
        <View
          style={{
            paddingTop: 8,
            paddingHorizontal: 12,
            paddingBottom: 8,
            borderBottomWidth: 1,
            borderBottomColor: isDark ? THEME.borderDark : THEME.borderLight,
            backgroundColor: isDark ? THEME.darkCard : THEME.cardLight,
          }}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              style={{
                width: 40,
                height: 40,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ArrowLeft size={22} color={textColor} strokeWidth={2} />
            </Pressable>
            <Text
              style={{
                flex: 1,
                marginLeft: 4,
                fontSize: 18,
                fontWeight: "700",
                color: textColor,
              }}
              numberOfLines={1}
            >
              {step === "preview"
                ? "Your photo"
                : step === "review"
                  ? "Confirm meal"
                  : step === "calculating"
                    ? "Scoring"
                    : "Scan food"}
            </Text>
          </View>
        </View>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingTop: 16,
            paddingBottom:
              Math.max(insets.bottom, 16) + (step === "review" ? 100 : 16),
          }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.content}>
            {step === "capture" && renderCaptureStep()}
            {step === "preview" && renderPreviewStep()}
            {step === "review" && renderReviewStep()}
            {step === "calculating" && renderCalculatingStep()}
          </View>
        </ScrollView>

        {step === "review" ? (
          <View
            style={[
              styles.scoreFooter,
              {
                backgroundColor: bgColor,
                borderTopColor: borderColor,
                paddingBottom: Math.max(insets.bottom, 12),
              },
            ]}
          >
            <Pressable
              onPress={() => void calculateMealScore()}
              disabled={!canCalculate}
              accessibilityRole="button"
              accessibilityLabel="Get FoodScan comparison score"
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: THEME.primary,
                paddingVertical: 18,
                paddingHorizontal: 24,
                borderRadius: 16,
                opacity: canCalculate ? 1 : 0.45,
                shadowColor: THEME.primary,
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.25,
                shadowRadius: 8,
                elevation: 4,
              }}
            >
              <Search size={18} color="#fff" style={{ marginRight: 8 }} />
              <Text style={{ color: "#fff", fontWeight: "700", fontSize: 16 }}>
                Get comparison score
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {visionConsentModal}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, paddingHorizontal: 20 },
  centred: { alignItems: "center", paddingVertical: 32 },

  analyzingRoot: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 24,
  },
  analyzingScreenTitle: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: -0.3,
  },
  analyzingScreenKicker: {
    fontSize: 14,
    marginTop: 6,
    marginBottom: 20,
    textAlign: "center",
  },
  analyzingPhotoCard: {
    width: "100%",
    maxWidth: 340,
    aspectRatio: 4 / 3,
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
    backgroundColor: "#000",
  },
  analyzingPhotoImage: {
    width: "100%",
    height: "100%",
  },
  analyzingPhotoOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  analyzingPhotoPlaceholder: {
    width: "100%",
    maxWidth: 340,
    aspectRatio: 4 / 3,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(0,0,0,0.06)",
  },
  analyzingHintLine: {
    fontSize: 16,
    fontWeight: "600",
    marginTop: 22,
    textAlign: "center",
    paddingHorizontal: 16,
  },
  analyzingSubtitle: {
    fontSize: 13,
    marginTop: 10,
    textAlign: "center",
    lineHeight: 19,
    paddingHorizontal: 20,
  },
  analyzingCancel: { marginTop: 28 },

  heading: {
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    marginBottom: 8,
  },
  subheading: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 24,
    lineHeight: 20,
  },

  takePhotoLabel: { color: "#fff", fontSize: 17, fontWeight: "700" },

  retakeBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: 2,
    marginTop: 12,
  },
  manualEntryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
    marginTop: 4,
  },

  photoPreview: {
    height: 200,
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 16,
    borderWidth: 1,
  },
  photoImage: { width: "100%", height: "100%" },

  blendBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },
  visionConfigBanner: {
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
  },

  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    marginBottom: 4,
  },

  mealCard: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 14,
  },
  mealNameInput: {
    minHeight: 52,
    paddingTop: 12,
    paddingBottom: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: "600",
    lineHeight: 22,
  },
  ingredientsSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    marginTop: 4,
    marginBottom: 0,
  },
  ingredientBlock: {
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 10,
    gap: 8,
  },
  ingredientNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ingredientNameWrap: {
    flex: 1,
    minWidth: 0,
  },
  ingredientNameInput: {
    width: "100%",
    minHeight: 44,
    paddingHorizontal: 14,
  },
  trashBesideName: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },

  blendTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  drinkTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    borderWidth: 1,
  },
  badgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 20,
    borderWidth: 1,
    gap: 5,
  },
  badgeDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { fontSize: 12, fontWeight: "600" },

  input: {
    borderWidth: 1,
    borderRadius: 14,
  },
  portionInput: {
    minHeight: 44,
    paddingHorizontal: 14,
  },

  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: 10,
    borderStyle: "dashed",
    alignSelf: "flex-start",
    marginBottom: 16,
  },

  scoreFooter: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },

  recognizingLabel: {
    fontSize: 16,
    fontWeight: "600",
    marginTop: 16,
    marginBottom: 6,
    textAlign: "center",
  },

  errorText: {
    color: "#ef4444",
    fontSize: 13,
    marginBottom: 12,
    textAlign: "center",
  },
});
