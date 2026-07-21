import { useFocusEffect } from "@react-navigation/native";
import { requireOptionalNativeModule } from "expo-modules-core";
import { useRouter } from "expo-router";
import { ArrowLeft, Camera, ImageIcon, ScanText, Search } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  Text as RNText,
  ScrollView,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AiThirdPartyConsentPanel } from "@/components/ai-third-party-consent-panel";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import {
  getAiThirdPartySharingConsent,
  setAiThirdPartySharingConsent,
} from "@/lib/ai-third-party-consent";
import {
  clearSelectedProductForLabel,
  getSelectedProductForLabel,
  setLabelLookupResults,
} from "@/lib/label-pick-store";
import { getAverageNutrimentsForQuery } from "@/lib/open-food-facts";
import {
  formatNutrientField,
  isLabelOcrAvailable,
  readNutritionLabelFromImage,
  type LabelOcrResult,
} from "@/lib/read-label";
import { analyzeProduct } from "@/lib/scoring";
import { searchProductsUnified } from "@/lib/search-products-online";
import { addToScanHistory, getHealthProfile } from "@/lib/storage";
import { lockColorSchemeWhile } from "@/lib/theme-preference";
import { THEME } from "@/lib/theme";
import { resolveBase64ForVision } from "@/lib/vision-image";
import type { ProductResult, ScanResult } from "@/types/food";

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

export default function LabelScanScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const pageBg = isDark ? THEME.darkBg : THEME.bgLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const border = isDark ? "#243328" : THEME.borderLight;
  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;
  const inputBg = isDark ? "#0a0a0a" : "#f7fcf9";

  const [imageUri, setImageUri] = React.useState<string | null>(null);
  const [productName, setProductName] = React.useState("");
  const [brands, setBrands] = React.useState("");
  const [ingredientsText, setIngredientsText] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const [kcal, setKcal] = React.useState("");
  const [protein, setProtein] = React.useState("");
  const [carbs, setCarbs] = React.useState("");
  const [fat, setFat] = React.useState("");
  const [sodiumMg, setSodiumMg] = React.useState("");
  const [sugarG, setSugarG] = React.useState("");

  const [lookupSearching, setLookupSearching] = React.useState(false);
  const [ocrRunning, setOcrRunning] = React.useState(false);
  const [ocrNote, setOcrNote] = React.useState<string | null>(null);
  const [ocrConsentOpen, setOcrConsentOpen] = React.useState(false);
  const [ocrConsentBusy, setOcrConsentBusy] = React.useState(false);
  const [pendingPickerBase64, setPendingPickerBase64] = React.useState<
    string | null
  >(null);
  const pendingAfterOcrConsent = React.useRef<(() => void) | null>(null);
  const ocrAvailable = isLabelOcrAvailable();

  const fillFromProduct = React.useCallback((p: ProductResult) => {
    setProductName(p.product_name ?? "");
    setBrands(p.brands ?? "");
    setIngredientsText(p.ingredients_text_en ?? p.ingredients_text ?? "");
    const n = p.nutriments;
    if (n) {
      if (n["energy-kcal_100g"] != null)
        setKcal(String(Math.round(n["energy-kcal_100g"])));
      if (n.sodium_100g != null) setSodiumMg(String(Math.round(n.sodium_100g)));
      if (n.sugars_100g != null)
        setSugarG(String(Math.round(n.sugars_100g * 10) / 10));
      if (n.carbohydrates_100g != null) setCarbs(String(n.carbohydrates_100g));
      if (n.proteins_100g != null) setProtein(String(n.proteins_100g));
      if (n.fat_100g != null) setFat(String(n.fat_100g));
    }
  }, []);

  useFocusEffect(
    React.useCallback(() => {
      const selected = getSelectedProductForLabel();
      if (selected) {
        fillFromProduct(selected);
        clearSelectedProductForLabel();
      }
    }, [fillFromProduct]),
  );

  React.useEffect(() => {
    const lock = lockColorSchemeWhile(ocrConsentOpen);
    return () => lock.dispose();
  }, [ocrConsentOpen]);

  const applyOcrResult = React.useCallback((r: LabelOcrResult) => {
    if (r.productName) setProductName(r.productName);
    if (r.brand) setBrands(r.brand);
    if (r.ingredientsText) setIngredientsText(r.ingredientsText);
    const n = r.per100g;
    const kcalStr = formatNutrientField(n.energyKcal);
    const proteinStr = formatNutrientField(n.proteinG);
    const carbsStr = formatNutrientField(n.carbsG);
    const fatStr = formatNutrientField(n.fatG);
    const sodiumStr = formatNutrientField(n.sodiumMg);
    const sugarStr = formatNutrientField(n.sugarsG);
    if (kcalStr) setKcal(kcalStr);
    if (proteinStr) setProtein(proteinStr);
    if (carbsStr) setCarbs(carbsStr);
    if (fatStr) setFat(fatStr);
    if (sodiumStr) setSodiumMg(sodiumStr);
    if (sugarStr) setSugarG(sugarStr);
  }, []);

  const runOcr = React.useCallback(
    async (uri: string, pickerBase64: string | null) => {
      setOcrRunning(true);
      setError(null);
      setOcrNote(null);
      try {
        const resolved = await resolveBase64ForVision(uri, pickerBase64);
        if (!resolved.ok) {
          setError(
            resolved.reason === "heic"
              ? "This photo is HEIC, which OCR cannot read. On iPhone: Settings → Camera → Formats → Most Compatible."
              : "Could not read this image for OCR. Try another photo.",
          );
          return;
        }
        const result = await readNutritionLabelFromImage(resolved.base64);
        if (result.ocrError && !result.productName && !result.ingredientsText) {
          setError(result.ocrError);
          return;
        }
        applyOcrResult(result);
        if (result.ocrError) {
          setError(result.ocrError);
        } else if (result.estimatedFromServing) {
          setOcrNote(
            "Filled from per-serving values (estimated to per 100g). Double-check before Analyze.",
          );
        } else {
          setOcrNote(
            `Label read${result.confidence ? ` · ${result.confidence}% confidence` : ""}. Edit anything that looks wrong.`,
          );
        }
      } catch {
        setError("OCR failed. Enter details manually or try another photo.");
      } finally {
        setOcrRunning(false);
      }
    },
    [applyOcrResult],
  );

  const runAfterOcrConsent = React.useCallback(
    (fn: () => void) => {
      void (async () => {
        if (!ocrAvailable) {
          fn();
          return;
        }
        if (await getAiThirdPartySharingConsent()) {
          fn();
          return;
        }
        pendingAfterOcrConsent.current = fn;
        setOcrConsentOpen(true);
      })();
    },
    [ocrAvailable],
  );

  const pickOrTake = async (mode: "camera" | "library") => {
    const ImagePicker = await getImagePicker();
    if (!ImagePicker) {
      setError(
        "Image picker is not available in this build. Rebuild the app (expo run:ios) after installing native modules.",
      );
      return;
    }
    const perm =
      mode === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError(
        mode === "camera"
          ? "Camera permission is required."
          : "Photo library permission is required.",
      );
      return;
    }
    const result =
      mode === "camera"
        ? await ImagePicker.launchCameraAsync({
            allowsEditing: true,
            quality: 0.8,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: true,
            quality: 0.8,
            base64: true,
          });
    if (!result.canceled && result.assets[0]) {
      const uri = result.assets[0].uri;
      const b64 = result.assets[0].base64?.trim() || null;
      setImageUri(uri);
      setPendingPickerBase64(b64);
      setError(null);
      setOcrNote(null);
      if (ocrAvailable) {
        runAfterOcrConsent(() => void runOcr(uri, b64));
      }
    }
  };

  const rereadLabel = () => {
    if (!imageUri || ocrRunning) return;
    if (!ocrAvailable) {
      setError(
        "OCR needs EXPO_PUBLIC_OPENAI_API_KEY or Supabase + read-nutrition-label.",
      );
      return;
    }
    runAfterOcrConsent(() => void runOcr(imageUri, pendingPickerBase64));
  };

  const toNumber = (s: string): number | undefined => {
    const v = Number(String(s).trim());
    return Number.isFinite(v) ? v : undefined;
  };

  const runLookup = async () => {
    const prod = productName.trim();
    const brand = brands.trim();
    const q = [prod, brand].filter(Boolean).join(" ");
    if (!q) {
      setError("Enter a product name or brand to look up.");
      return;
    }
    setLookupSearching(true);
    setError(null);
    try {
      const profile = await getHealthProfile().catch(() => null);
      const merged = await searchProductsUnified(q, {
        pageSize: 30,
        countryCode: profile?.countryCode,
        brandText: brand || undefined,
      });
      setLabelLookupResults(merged);
      const params = new URLSearchParams({ q });
      if (prod) params.set("product", prod);
      if (brand) params.set("brand", brand);
      router.push(`/label-pick?${params.toString()}`);
    } catch {
      setError("Lookup failed. Check your connection and try again.");
    } finally {
      setLookupSearching(false);
    }
  };

  const analyze = async () => {
    if (!productName.trim() && !ingredientsText.trim()) {
      setError("Add at least a product name or ingredients text.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const hasNutrients =
        [kcal, protein, carbs, fat, sodiumMg, sugarG].some((s) =>
          String(s).trim(),
        ) || ingredientsText.trim().length > 0;

      let product: ProductResult;

      if (!hasNutrients) {
        const query = [productName.trim(), brands.trim()]
          .filter(Boolean)
          .join(" ");
        const profile = await getHealthProfile().catch(() => null);
        const found = query
          ? await searchProductsUnified(query, {
              pageSize: 5,
              countryCode: profile?.countryCode,
            })
          : [];
        if (found.length > 0) {
          product = { ...found[0], code: `manual-${Date.now()}` };
        } else {
          const avgNut = query
            ? await getAverageNutrimentsForQuery(query)
            : undefined;
          product = {
            code: `manual-${Date.now()}`,
            product_name: productName.trim() || "Custom label item",
            brands: brands.trim() || undefined,
            ingredients_text: ingredientsText.trim() || undefined,
            nutriments: avgNut,
          };
        }
      } else {
        product = {
          code: `manual-${Date.now()}`,
          product_name: productName.trim() || "Custom label item",
          brands: brands.trim() || undefined,
          ingredients_text: ingredientsText.trim() || undefined,
          nutriments: {
            "energy-kcal_100g": toNumber(kcal),
            proteins_100g: toNumber(protein),
            carbohydrates_100g: toNumber(carbs),
            fat_100g: toNumber(fat),
            sodium_100g: toNumber(sodiumMg),
            sugars_100g: toNumber(sugarG),
          },
        };
      }

      const profile = await getHealthProfile();
      const analysis = analyzeProduct(profile, product);
      const scan: ScanResult = {
        id: `${Date.now()}-${product.code}`,
        timestamp: Date.now(),
        source: "label",
        barcode: product.code,
        product,
        healthRisks: analysis.healthRisks,
        analysis,
      };
      await addToScanHistory(scan);
      router.replace(`/results/${scan.id}`);
    } catch {
      setError("Something went wrong. Please try again.");
      setLoading(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      {/* Header */}
      <View
        style={{
          paddingTop: 8,
          backgroundColor: isDark ? THEME.darkCard : THEME.cardLight,
          borderBottomWidth: 1,
          borderBottomColor: isDark ? THEME.borderDark : THEME.borderLight,
        }}
      >
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 12,
            paddingBottom: 10,
            height: 44 + Math.max(0, Math.min(insets.top, 12)),
          }}
        >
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
            <ArrowLeft size={22} color={textPrimary} strokeWidth={2} />
          </Pressable>
          <RNText
            style={{
              flex: 1,
              marginLeft: 4,
              fontSize: 18,
              fontWeight: "700",
              color: textPrimary,
            }}
            numberOfLines={1}
          >
            Describe food
          </RNText>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 120 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <RNText style={{ color: textMuted, fontSize: 14, marginBottom: 14 }}>
          Snap the nutrition label — OCR fills name, ingredients, and per-100g
          nutrition. Edit anything that looks off, then Analyze. For a plated
          meal, use Photo scan instead.
        </RNText>

        <Pressable
          onPress={() => router.push("/photo")}
          accessibilityRole="button"
          accessibilityLabel="Open photo meal scan"
          style={{
            marginBottom: 14,
            paddingVertical: 10,
            paddingHorizontal: 12,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: isDark ? "#243328" : THEME.borderLight,
            backgroundColor: isDark ? "#121a14" : THEME.white,
          }}
        >
          <RNText
            style={{
              color: THEME.primaryBright,
              fontSize: 13,
              fontWeight: "700",
            }}
          >
            Scanning a meal on a plate? Use Photo scan →
          </RNText>
        </Pressable>

        {/* Photo shortcuts */}
        <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
          <Pressable
            onPress={() => void pickOrTake("camera")}
            disabled={ocrRunning}
            accessibilityRole="button"
            accessibilityLabel="Take a photo of the nutrition label"
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: cardBg,
              paddingHorizontal: 14,
              paddingVertical: 12,
              opacity: ocrRunning ? 0.6 : 1,
            }}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              <Camera size={18} color={THEME.primaryBright} strokeWidth={2.2} />
            </View>
            <RNText
              style={{ color: textPrimary, fontSize: 14, fontWeight: "600" }}
            >
              Label photo
            </RNText>
          </Pressable>
          <Pressable
            onPress={() => void pickOrTake("library")}
            disabled={ocrRunning}
            accessibilityRole="button"
            accessibilityLabel="Choose a photo from your library"
            style={{
              flex: 1,
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: cardBg,
              paddingHorizontal: 14,
              paddingVertical: 12,
              opacity: ocrRunning ? 0.6 : 1,
            }}
          >
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 11,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              <ImageIcon
                size={18}
                color={THEME.primaryBright}
                strokeWidth={2.2}
              />
            </View>
            <RNText
              style={{ color: textPrimary, fontSize: 14, fontWeight: "600" }}
            >
              Library
            </RNText>
          </Pressable>
        </View>

        {imageUri ? (
          <View style={{ marginBottom: 16 }}>
            <View
              style={{
                height: 160,
                width: "100%",
                borderRadius: 16,
                overflow: "hidden",
                borderWidth: 1,
                borderColor: border,
                backgroundColor: cardBg,
              }}
            >
              <Image
                source={{ uri: imageUri }}
                style={{ width: "100%", height: "100%" }}
                resizeMode="cover"
              />
            </View>
            {ocrRunning ? (
              <View style={{ marginTop: 10 }}>
                <SproutHeroLoader
                  height={100}
                  size={52}
                  label="Reading label…"
                />
              </View>
            ) : ocrAvailable ? (
              <Pressable
                onPress={rereadLabel}
                accessibilityRole="button"
                accessibilityLabel="Re-read label with OCR"
                style={{
                  marginTop: 10,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: border,
                  backgroundColor: cardBg,
                }}
              >
                <ScanText
                  size={18}
                  color={THEME.primaryBright}
                  strokeWidth={2.2}
                />
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  Re-read label (OCR)
                </RNText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {error ? (
          <RNText style={{ color: "#ef4444", fontSize: 13, marginBottom: 12 }}>
            {error}
          </RNText>
        ) : null}
        {ocrNote && !error ? (
          <RNText
            style={{
              color: THEME.primaryBright,
              fontSize: 13,
              marginBottom: 12,
              lineHeight: 18,
            }}
          >
            {ocrNote}
          </RNText>
        ) : null}

        {/* Product details */}
        <View
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: cardBg,
            padding: 16,
            marginBottom: 14,
            gap: 14,
          }}
        >
          <RNText
            style={{ color: textPrimary, fontSize: 16, fontWeight: "700" }}
          >
            Product details
          </RNText>

          <Field
            label="Product name"
            value={productName}
            onChange={setProductName}
            placeholder="e.g. Granola bar"
            textPrimary={textPrimary}
            textMuted={textMuted}
            inputBg={inputBg}
            border={border}
          />
          <Field
            label="Brand (optional)"
            value={brands}
            onChange={setBrands}
            placeholder="e.g. Dunkin"
            textPrimary={textPrimary}
            textMuted={textMuted}
            inputBg={inputBg}
            border={border}
          />

          <Pressable
            onPress={() => void runLookup()}
            disabled={
              lookupSearching || (!productName.trim() && !brands.trim())
            }
            accessibilityRole="button"
            accessibilityLabel="Look up product in the food database"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 8,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              paddingVertical: 12,
              opacity:
                lookupSearching || (!productName.trim() && !brands.trim())
                  ? 0.5
                  : 1,
            }}
          >
            {lookupSearching ? (
              <ActivityIndicator color={THEME.primaryBright} size="small" />
            ) : (
              <Search size={16} color={THEME.primaryBright} strokeWidth={2.2} />
            )}
            <RNText
              style={{
                color: THEME.primaryBright,
                fontSize: 14,
                fontWeight: "600",
              }}
            >
              {lookupSearching ? "Searching…" : "Look up in database"}
            </RNText>
          </Pressable>

          <Field
            label="Ingredients"
            value={ingredientsText}
            onChange={setIngredientsText}
            placeholder="Paste the ingredients list…"
            textPrimary={textPrimary}
            textMuted={textMuted}
            inputBg={inputBg}
            border={border}
            multiline
          />
        </View>

        {/* Nutrition */}
        <View
          style={{
            borderRadius: 20,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: cardBg,
            padding: 16,
            gap: 14,
          }}
        >
          <View>
            <RNText
              style={{ color: textPrimary, fontSize: 16, fontWeight: "700" }}
            >
              Nutrition (per 100g)
            </RNText>
            <RNText style={{ color: textMuted, fontSize: 13, marginTop: 2 }}>
              Optional — improves scoring accuracy
            </RNText>
          </View>

          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field
              label="Calories"
              value={kcal}
              onChange={setKcal}
              placeholder="250"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
            <Field
              label="Sodium (mg)"
              value={sodiumMg}
              onChange={setSodiumMg}
              placeholder="400"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field
              label="Sugar (g)"
              value={sugarG}
              onChange={setSugarG}
              placeholder="12"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
            <Field
              label="Carbs (g)"
              value={carbs}
              onChange={setCarbs}
              placeholder="35"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
          </View>
          <View style={{ flexDirection: "row", gap: 10 }}>
            <Field
              label="Protein (g)"
              value={protein}
              onChange={setProtein}
              placeholder="8"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
            <Field
              label="Fat (g)"
              value={fat}
              onChange={setFat}
              placeholder="10"
              textPrimary={textPrimary}
              textMuted={textMuted}
              inputBg={inputBg}
              border={border}
              flex
              numeric
            />
          </View>
        </View>
      </ScrollView>

      {/* Sticky analyze CTA */}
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
        {loading ? (
          <SproutHeroLoader height={64} size={44} label="Analyzing…" />
        ) : (
          <Pressable
            onPress={() => void analyze()}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Analyze food"
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: THEME.primary,
              borderRadius: 16,
              paddingVertical: 16,
              shadowColor: THEME.primary,
              shadowOffset: { width: 0, height: 4 },
              shadowOpacity: 0.25,
              shadowRadius: 8,
              elevation: 4,
            }}
          >
            <RNText
              style={{
                color: THEME.white,
                fontSize: 17,
                fontWeight: "700",
              }}
            >
              Analyze
            </RNText>
          </Pressable>
        )}
      </View>

      <Modal
        visible={ocrConsentOpen}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          pendingAfterOcrConsent.current = null;
          setOcrConsentOpen(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: isDark ? THEME.darkBg : THEME.bgLight,
            paddingTop: 12,
          }}
        >
          <AiThirdPartyConsentPanel
            variant="label_ocr"
            isDark={isDark}
            busy={ocrConsentBusy}
            onDecline={() => {
              pendingAfterOcrConsent.current = null;
              setOcrConsentOpen(false);
              setOcrNote(
                "Photo saved as reference only. Enter details manually, or agree to AI sharing to use OCR.",
              );
            }}
            onAgree={async () => {
              setOcrConsentBusy(true);
              try {
                await setAiThirdPartySharingConsent(true);
                const fn = pendingAfterOcrConsent.current;
                pendingAfterOcrConsent.current = null;
                setOcrConsentOpen(false);
                fn?.();
              } finally {
                setOcrConsentBusy(false);
              }
            }}
          />
        </View>
      </Modal>
    </View>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
  textPrimary,
  textMuted,
  inputBg,
  border,
  flex,
  multiline,
  numeric,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  textPrimary: string;
  textMuted: string;
  inputBg: string;
  border: string;
  flex?: boolean;
  multiline?: boolean;
  numeric?: boolean;
}) {
  return (
    <View style={{ flex: flex ? 1 : undefined, gap: 6 }}>
      <RNText style={{ color: textPrimary, fontSize: 13, fontWeight: "600" }}>
        {label}
      </RNText>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={textMuted}
        keyboardType={numeric ? "decimal-pad" : "default"}
        multiline={multiline}
        textAlignVertical={multiline ? "top" : "center"}
        style={{
          borderRadius: 14,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: inputBg,
          paddingHorizontal: 14,
          paddingVertical: multiline ? 12 : 12,
          minHeight: multiline ? 100 : 46,
          color: textPrimary,
          fontSize: 15,
        }}
      />
    </View>
  );
}
