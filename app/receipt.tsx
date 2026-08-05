import { requireOptionalNativeModule } from "expo-modules-core";
import { useRouter } from "expo-router";
import {
  ArrowLeft,
  Camera,
  ImageIcon,
  Plus,
  Receipt,
  Trash2,
} from "lucide-react-native";
import * as React from "react";
import {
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
import { createReceiptTrip } from "@/lib/receipt-resolve";
import { rememberStoreFromReceipt } from "@/lib/preferred-store";
import { setReceiptTrip } from "@/lib/receipt-trip-store";
import {
  isReceiptOcrAvailable,
  readReceiptFromImage,
  type ReceiptLineItem,
} from "@/lib/read-receipt";
import { lockColorSchemeWhile } from "@/lib/theme-preference";
import { THEME } from "@/lib/theme";
import { resolveBase64ForVision } from "@/lib/vision-image";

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

type EditableLine = ReceiptLineItem & { key: string };

export default function ReceiptScanScreen() {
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
  const [pendingPickerBase64, setPendingPickerBase64] = React.useState<
    string | null
  >(null);
  const [storeName, setStoreName] = React.useState("");
  const [lines, setLines] = React.useState<EditableLine[]>([]);
  const [ocrRunning, setOcrRunning] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [ocrNote, setOcrNote] = React.useState<string | null>(null);
  const [ocrConfidence, setOcrConfidence] = React.useState(0);
  const [ocrConsentOpen, setOcrConsentOpen] = React.useState(false);
  const [ocrConsentBusy, setOcrConsentBusy] = React.useState(false);
  const pendingAfterOcrConsent = React.useRef<(() => void) | null>(null);
  const ocrAvailable = isReceiptOcrAvailable();

  React.useEffect(() => {
    const lock = lockColorSchemeWhile(ocrConsentOpen);
    return () => lock.dispose();
  }, [ocrConsentOpen]);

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
        const result = await readReceiptFromImage(resolved.base64);
        if (result.ocrError && result.items.length === 0) {
          setError(result.ocrError);
          return;
        }
        if (result.storeName) setStoreName(result.storeName);
        setOcrConfidence(result.confidence);
        setLines(
          result.items.map((item, i) => ({
            ...item,
            key: `${Date.now()}-${i}`,
          })),
        );
        if (result.ocrError) {
          setError(result.ocrError);
        } else {
          setOcrNote(
            result.items.length
              ? `Found ${result.items.length} food line${result.items.length === 1 ? "" : "s"}${result.confidence ? ` · ${result.confidence}% confidence` : ""}. Edit anything that looks wrong.`
              : "No food items found. Add lines manually or try a clearer photo.",
          );
        }
      } catch {
        setError("Receipt OCR failed. Try another photo or add items manually.");
      } finally {
        setOcrRunning(false);
      }
    },
    [],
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
            allowsEditing: false,
            quality: 0.85,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            allowsEditing: false,
            quality: 0.85,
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
      } else {
        setError(
          "Receipt OCR needs EXPO_PUBLIC_OPENAI_API_KEY or Supabase + read-receipt.",
        );
      }
    }
  };

  const updateLine = (key: string, patch: Partial<ReceiptLineItem>) => {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, ...patch } : l)),
    );
  };

  const removeLine = (key: string) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const addLine = () => {
    setLines((prev) => [
      ...prev,
      {
        key: `manual-${Date.now()}`,
        rawText: "",
        productHint: "",
        brandHint: null,
        quantity: null,
        price: null,
        confidence: 100,
      },
    ]);
  };

  const analyzeTrip = () => {
    const usable = lines
      .map((l) => ({
        rawText: l.rawText || l.productHint,
        productHint: l.productHint.trim(),
        brandHint: l.brandHint?.trim() || null,
        quantity: l.quantity,
        price: l.price,
        confidence: l.confidence,
      }))
      .filter((l) => l.productHint.length > 0);

    if (usable.length === 0) {
      setError("Add at least one food item before analyzing.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const trip = createReceiptTrip({
        storeName: storeName.trim() || null,
        purchasedAt: null,
        items: usable,
        ocrConfidence: ocrConfidence,
        imageUri,
      });
      setReceiptTrip(trip);
      void rememberStoreFromReceipt(storeName.trim() || null);
      router.push("/receipt-trip");
    } catch {
      setError("Could not start this trip. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <View
        style={{
          paddingTop: insets.top + 8,
          paddingHorizontal: 12,
          paddingBottom: 10,
          borderBottomWidth: 1,
          borderBottomColor: border,
          backgroundColor: pageBg,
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
            Scan receipt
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
          Snap a grocery receipt. We pull food lines, score each match for your
          profile, and suggest better swaps you can find in the same store.
        </RNText>

        <View style={{ flexDirection: "row", gap: 10, marginBottom: 16 }}>
          <Pressable
            onPress={() => void pickOrTake("camera")}
            disabled={ocrRunning || submitting}
            accessibilityRole="button"
            accessibilityLabel="Take a photo of the receipt"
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
              opacity: ocrRunning || submitting ? 0.6 : 1,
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
              Camera
            </RNText>
          </Pressable>
          <Pressable
            onPress={() => void pickOrTake("library")}
            disabled={ocrRunning || submitting}
            accessibilityRole="button"
            accessibilityLabel="Choose a receipt from your library"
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
              opacity: ocrRunning || submitting ? 0.6 : 1,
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
          <View
            style={{
              marginBottom: 16,
              borderRadius: 16,
              overflow: "hidden",
              borderWidth: 1,
              borderColor: border,
              backgroundColor: cardBg,
            }}
          >
            <Image
              source={{ uri: imageUri }}
              style={{ width: "100%", height: 160 }}
              resizeMode="cover"
            />
          </View>
        ) : (
          <View
            style={{
              marginBottom: 16,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: border,
              borderStyle: "dashed",
              backgroundColor: cardBg,
              paddingVertical: 28,
              alignItems: "center",
              gap: 8,
            }}
          >
            <Receipt size={28} color={THEME.primaryBright} strokeWidth={2} />
            <RNText style={{ color: textMuted, fontSize: 13 }}>
              Receipt photo appears here
            </RNText>
          </View>
        )}

        {ocrRunning ? (
          <View style={{ marginBottom: 16 }}>
            <SproutHeroLoader label="Reading receipt…" />
          </View>
        ) : null}

        {error ? (
          <RNText
            style={{
              color: "#ef4444",
              fontSize: 13,
              marginBottom: 12,
              lineHeight: 18,
            }}
          >
            {error}
          </RNText>
        ) : null}
        {ocrNote ? (
          <RNText
            style={{
              color: textMuted,
              fontSize: 13,
              marginBottom: 12,
              lineHeight: 18,
            }}
          >
            {ocrNote}
          </RNText>
        ) : null}

        <RNText
          style={{
            color: textPrimary,
            fontSize: 13,
            fontWeight: "700",
            marginBottom: 6,
          }}
        >
          Store
        </RNText>
        <TextInput
          value={storeName}
          onChangeText={setStoreName}
          placeholder="e.g. Trader Joe's, Kroger"
          placeholderTextColor={textMuted}
          style={{
            borderWidth: 1,
            borderColor: border,
            backgroundColor: inputBg,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            color: textPrimary,
            fontSize: 15,
            marginBottom: 18,
          }}
        />

        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 10,
          }}
        >
          <RNText
            style={{ color: textPrimary, fontSize: 13, fontWeight: "700" }}
          >
            Items ({lines.length})
          </RNText>
          <Pressable
            onPress={addLine}
            accessibilityRole="button"
            accessibilityLabel="Add item"
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingVertical: 4,
              paddingHorizontal: 8,
            }}
          >
            <Plus size={16} color={THEME.primaryBright} strokeWidth={2.4} />
            <RNText
              style={{
                color: THEME.primaryBright,
                fontSize: 13,
                fontWeight: "700",
              }}
            >
              Add
            </RNText>
          </Pressable>
        </View>

        {lines.map((line, idx) => (
          <View
            key={line.key}
            style={{
              marginBottom: 10,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: border,
              backgroundColor: cardBg,
              padding: 12,
              gap: 8,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <RNText style={{ color: textMuted, fontSize: 12 }}>
                #{idx + 1}
              </RNText>
              <Pressable
                onPress={() => removeLine(line.key)}
                accessibilityRole="button"
                accessibilityLabel={`Remove item ${idx + 1}`}
                hitSlop={8}
              >
                <Trash2 size={16} color={textMuted} strokeWidth={2} />
              </Pressable>
            </View>
            <TextInput
              value={line.productHint}
              onChangeText={(t) => updateLine(line.key, { productHint: t })}
              placeholder="Product name"
              placeholderTextColor={textMuted}
              style={{
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: textPrimary,
                fontSize: 15,
              }}
            />
            <TextInput
              value={line.brandHint ?? ""}
              onChangeText={(t) =>
                updateLine(line.key, { brandHint: t.trim() || null })
              }
              placeholder="Brand (optional)"
              placeholderTextColor={textMuted}
              style={{
                borderWidth: 1,
                borderColor: border,
                backgroundColor: inputBg,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                color: textPrimary,
                fontSize: 14,
              }}
            />
          </View>
        ))}
      </ScrollView>

      <View
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 12 + insets.bottom,
          borderTopWidth: 1,
          borderTopColor: border,
          backgroundColor: pageBg,
        }}
      >
        <Pressable
          onPress={analyzeTrip}
          disabled={ocrRunning || lines.length === 0}
          accessibilityRole="button"
          accessibilityLabel="Score receipt items"
          style={{
            borderRadius: 16,
            backgroundColor: THEME.primary,
            paddingVertical: 16,
            alignItems: "center",
            opacity: ocrRunning || lines.length === 0 ? 0.55 : 1,
          }}
        >
          <RNText style={{ color: "#fff", fontSize: 16, fontWeight: "800" }}>
            Score this trip
          </RNText>
        </Pressable>
      </View>

      <Modal
        visible={ocrConsentOpen}
        animationType="fade"
        transparent
        onRequestClose={() => {
          if (ocrConsentBusy) return;
          pendingAfterOcrConsent.current = null;
          setOcrConsentOpen(false);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.55)",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <View
            style={{
              borderRadius: 20,
              backgroundColor: cardBg,
              padding: 8,
              maxHeight: "90%",
            }}
          >
            <AiThirdPartyConsentPanel
              variant="receipt_ocr"
              isDark={isDark}
              busy={ocrConsentBusy}
              onDecline={() => {
                pendingAfterOcrConsent.current = null;
                setOcrConsentOpen(false);
                setError(
                  "Receipt OCR needs AI consent. You can still add items manually.",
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
        </View>
      </Modal>
    </View>
  );
}
