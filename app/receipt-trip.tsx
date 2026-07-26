import { useRouter } from "expo-router";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  RefreshCw,
  Store,
} from "lucide-react-native";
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
import { ScoreBadge } from "@/components/graphics/score-badge";
import { SproutHeroLoader } from "@/components/sprout-hero-loader";
import { getDisplayBrand, getDisplayProductName } from "@/lib/product-display";
import {
  makeReceiptScanResult,
  resolveReceiptTrip,
  tripSummary,
  type ReceiptSwapSuggestion,
  type ReceiptTrip,
  type ReceiptTripItem,
} from "@/lib/receipt-resolve";
import { getReceiptTrip, setReceiptTrip } from "@/lib/receipt-trip-store";
import { scoreBandLabel, scorePalette } from "@/lib/score-style";
import { addToScanHistory, getHealthProfile } from "@/lib/storage";
import {
  hydrateProductForSwapNavigation,
  makeSwapScanResult,
} from "@/lib/swaps";
import { THEME } from "@/lib/theme";
import type { ProductResult } from "@/types/food";

function availabilityLabel(
  a: ReceiptSwapSuggestion["availability"],
  storeLabel: string,
): string {
  if (a === "in_store_likely") return `Likely at ${storeLabel}`;
  if (a === "national_brand") return `Common at ${storeLabel}`;
  return "Widely available";
}

export default function ReceiptTripScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const isDark = useColorScheme() === "dark";
  const pageBg = isDark ? THEME.darkBg : THEME.bgLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const border = isDark ? "#243328" : THEME.borderLight;
  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;

  const [trip, setTrip] = React.useState<ReceiptTrip | null>(() =>
    getReceiptTrip(),
  );
  const [openingId, setOpeningId] = React.useState<string | null>(null);
  const [resolving, setResolving] = React.useState(false);
  const resolveStarted = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!trip) {
      const t = getReceiptTrip();
      if (t) setTrip(t);
    }
  }, [trip]);

  const tripId = trip?.id ?? null;

  React.useEffect(() => {
    if (!tripId) return;
    const current = getReceiptTrip();
    if (!current || current.id !== tripId) return;
    const needsResolve = current.items.some(
      (i) => i.status === "pending" || i.status === "resolving",
    );
    if (!needsResolve) return;
    if (resolveStarted.current === tripId) return;
    resolveStarted.current = tripId;

    let cancelled = false;
    setResolving(true);
    void (async () => {
      try {
        const profile = await getHealthProfile().catch(() => null);
        const done = await resolveReceiptTrip(
          current,
          profile,
          (item, index) => {
            if (cancelled) return;
            setTrip((prev) => {
              if (!prev || prev.id !== tripId) return prev;
              const items = [...prev.items];
              items[index] = item;
              const next = { ...prev, items };
              setReceiptTrip(next);
              return next;
            });
          },
        );
        if (!cancelled) {
          setTrip(done);
          setReceiptTrip(done);
        }
      } finally {
        if (!cancelled) setResolving(false);
        else if (resolveStarted.current === tripId) {
          resolveStarted.current = null;
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [tripId]);

  const summary = trip ? tripSummary(trip) : null;

  const openProduct = async (item: ReceiptTripItem) => {
    if (!item.product || !item.analysis) return;
    setOpeningId(item.id);
    try {
      let scanId = item.scanId;
      if (!scanId) {
        const scan = makeReceiptScanResult(item.product, item.analysis);
        await addToScanHistory(scan);
        scanId = scan.id;
        if (trip) {
          const next: ReceiptTrip = {
            ...trip,
            items: trip.items.map((i) =>
              i.id === item.id ? { ...i, scanId } : i,
            ),
          };
          setTrip(next);
          setReceiptTrip(next);
        }
      }
      router.push(`/results/${encodeURIComponent(scanId)}`);
    } finally {
      setOpeningId(null);
    }
  };

  const openSwap = async (swap: ReceiptSwapSuggestion) => {
    if (!swap.product) {
      const q = encodeURIComponent(swap.tip.suggestion);
      router.push(`/search-results?q=${q}`);
      return;
    }
    setOpeningId(`swap-${swap.product.code}`);
    try {
      const profile = await getHealthProfile().catch(() => null);
      const hydrated = await hydrateProductForSwapNavigation(swap.product);
      const scan = makeSwapScanResult(hydrated, profile);
      await addToScanHistory(scan);
      router.push(`/results/${encodeURIComponent(scan.id)}`);
    } finally {
      setOpeningId(null);
    }
  };

  if (!trip) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: pageBg,
          paddingTop: insets.top + 16,
          paddingHorizontal: 16,
        }}
      >
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          style={{ width: 40, height: 40, justifyContent: "center" }}
        >
          <ArrowLeft size={22} color={textPrimary} strokeWidth={2} />
        </Pressable>
        <RNText
          style={{
            marginTop: 24,
            color: textPrimary,
            fontSize: 18,
            fontWeight: "700",
          }}
        >
          No receipt trip yet
        </RNText>
        <RNText style={{ marginTop: 8, color: textMuted, fontSize: 14 }}>
          Scan a receipt first, then score the items.
        </RNText>
        <Pressable
          onPress={() => router.replace("/receipt")}
          style={{
            marginTop: 20,
            alignSelf: "flex-start",
            backgroundColor: THEME.primary,
            borderRadius: 14,
            paddingHorizontal: 16,
            paddingVertical: 12,
          }}
        >
          <RNText style={{ color: "#fff", fontWeight: "700" }}>
            Scan receipt
          </RNText>
        </Pressable>
      </View>
    );
  }

  const avgPalette =
    summary?.avgScore != null ? scorePalette(summary.avgScore) : null;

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
            Trip scores
          </RNText>
          <Pressable
            onPress={() => router.replace("/receipt")}
            accessibilityRole="button"
            accessibilityLabel="Scan another receipt"
            hitSlop={8}
            style={{ padding: 8 }}
          >
            <RefreshCw size={18} color={THEME.primaryBright} strokeWidth={2.2} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: 40 + insets.bottom,
        }}
      >
        {resolving ? (
          <View style={{ marginBottom: 14 }}>
            <SproutHeroLoader label="Matching & scoring cart…" />
          </View>
        ) : null}

        <View
          style={{
            borderRadius: 20,
            backgroundColor: cardBg,
            borderWidth: 1,
            borderColor: border,
            padding: 16,
            marginBottom: 16,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 10,
              marginBottom: 12,
            }}
          >
            <View
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: isDark
                  ? "rgba(34,197,94,0.16)"
                  : "rgba(21,128,61,0.1)",
              }}
            >
              <Store size={20} color={THEME.primaryBright} strokeWidth={2.2} />
            </View>
            <View style={{ flex: 1 }}>
              <RNText
                style={{
                  color: textPrimary,
                  fontSize: 17,
                  fontWeight: "800",
                }}
                numberOfLines={1}
              >
                {trip.storeLabel}
              </RNText>
              <RNText style={{ color: textMuted, fontSize: 13, marginTop: 2 }}>
                {summary?.matched ?? 0} matched
                {(summary?.unmatched ?? 0) > 0
                  ? ` · ${summary?.unmatched} unmatched`
                  : ""}
                {summary?.swapCount
                  ? ` · ${summary.swapCount} better swap${summary.swapCount === 1 ? "" : "s"}`
                  : ""}
              </RNText>
            </View>
            {summary?.avgScore != null ? (
              <ScoreBadge score={summary.avgScore} isDark={isDark} size={52} />
            ) : null}
          </View>
          {avgPalette && summary?.avgScore != null ? (
            <View
              style={{
                alignSelf: "flex-start",
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 8,
                backgroundColor: isDark
                  ? avgPalette.softDark
                  : avgPalette.chipLight,
              }}
            >
              <RNText
                style={{
                  color: avgPalette.chipText,
                  fontSize: 12,
                  fontWeight: "700",
                }}
              >
                Trip avg {summary.avgScore} · {scoreBandLabel(summary.avgScore)}
              </RNText>
            </View>
          ) : null}
          {(summary?.belowThreshold ?? 0) > 0 ? (
            <RNText
              style={{
                color: textMuted,
                fontSize: 13,
                marginTop: 10,
                lineHeight: 18,
              }}
            >
              {summary!.belowThreshold} item
              {summary!.belowThreshold === 1 ? "" : "s"} could use a better pick
              at {trip.storeLabel}.
            </RNText>
          ) : null}
        </View>

        {trip.items.map((item) => (
          <TripItemCard
            key={item.id}
            item={item}
            storeLabel={trip.storeLabel}
            isDark={isDark}
            cardBg={cardBg}
            border={border}
            textPrimary={textPrimary}
            textMuted={textMuted}
            opening={openingId === item.id}
            openingSwapId={openingId}
            onOpen={() => void openProduct(item)}
            onOpenSwap={(s) => void openSwap(s)}
          />
        ))}
      </ScrollView>
    </View>
  );
}

function TripItemCard(props: {
  item: ReceiptTripItem;
  storeLabel: string;
  isDark: boolean;
  cardBg: string;
  border: string;
  textPrimary: string;
  textMuted: string;
  opening: boolean;
  openingSwapId: string | null;
  onOpen: () => void;
  onOpenSwap: (s: ReceiptSwapSuggestion) => void;
}) {
  const {
    item,
    storeLabel,
    isDark,
    cardBg,
    border,
    textPrimary,
    textMuted,
    opening,
    openingSwapId,
    onOpen,
    onOpenSwap,
  } = props;

  const matched = item.status === "matched" && item.product && item.analysis;
  const score = item.analysis?.overallScore;
  const palette = score != null ? scorePalette(score) : null;

  return (
    <View
      style={{
        marginBottom: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: border,
        backgroundColor: cardBg,
        overflow: "hidden",
      }}
    >
      <Pressable
        onPress={matched ? onOpen : undefined}
        disabled={!matched || opening}
        accessibilityRole={matched ? "button" : undefined}
        accessibilityLabel={
          matched
            ? `Open ${getDisplayProductName(item.product as ProductResult)}`
            : undefined
        }
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 12,
          padding: 14,
          opacity: opening ? 0.7 : 1,
        }}
      >
        {matched && score != null ? (
          <ScoreBadge score={score} isDark={isDark} size={46} />
        ) : (
          <View
            style={{
              width: 46,
              height: 46,
              borderRadius: 23,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark
                ? "rgba(255,255,255,0.06)"
                : "rgba(15,23,42,0.06)",
            }}
          >
            <RNText style={{ color: textMuted, fontSize: 11, fontWeight: "700" }}>
              —
            </RNText>
          </View>
        )}

        <View style={{ flex: 1, minWidth: 0 }}>
          <RNText
            style={{ color: textPrimary, fontSize: 15, fontWeight: "700" }}
            numberOfLines={2}
          >
            {matched
              ? getDisplayProductName(item.product!)
              : item.line.productHint || item.line.rawText}
          </RNText>
          <RNText
            style={{ color: textMuted, fontSize: 12, marginTop: 3 }}
            numberOfLines={1}
          >
            {matched
              ? [
                  getDisplayBrand(item.product!),
                  item.matchConfidence
                    ? `${item.matchConfidence}% match`
                    : null,
                  score != null ? scoreBandLabel(score) : null,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : item.status === "unmatched"
                ? item.error || "No catalog match"
                : item.status === "resolving"
                  ? "Looking up…"
                  : "Pending"}
          </RNText>
        </View>

        {opening ? (
          <ActivityIndicator color={THEME.primaryBright} />
        ) : matched ? (
          <ChevronRight size={18} color={textMuted} strokeWidth={2} />
        ) : null}
      </Pressable>

      {item.swaps.length > 0 ? (
        <View
          style={{
            borderTopWidth: 1,
            borderTopColor: border,
            paddingHorizontal: 12,
            paddingVertical: 10,
            gap: 8,
            backgroundColor: isDark ? "rgba(34,197,94,0.06)" : "rgba(21,128,61,0.04)",
          }}
        >
          <RNText
            style={{
              color: THEME.primaryBright,
              fontSize: 12,
              fontWeight: "700",
            }}
          >
            Better at {storeLabel}
          </RNText>
          {item.swaps.map((swap, i) => {
            const swapKey = swap.product
              ? `swap-${swap.product.code}`
              : `tip-${i}`;
            const busy = openingSwapId === swapKey;
            return (
              <Pressable
                key={swapKey}
                onPress={() => onOpenSwap(swap)}
                disabled={busy}
                accessibilityRole="button"
                accessibilityLabel={`Swap suggestion ${swap.tip.suggestion}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                  paddingVertical: 8,
                  paddingHorizontal: 10,
                  borderRadius: 12,
                  backgroundColor: cardBg,
                  borderWidth: 1,
                  borderColor: border,
                  opacity: busy ? 0.7 : 1,
                }}
              >
                {swap.score != null ? (
                  <ScoreBadge score={swap.score} isDark={isDark} size={36} />
                ) : (
                  <View
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 10,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: palette?.chipLight ?? "rgba(21,128,61,0.1)",
                    }}
                  >
                    <ArrowRight
                      size={16}
                      color={THEME.primaryBright}
                      strokeWidth={2.2}
                    />
                  </View>
                )}
                <View style={{ flex: 1, minWidth: 0 }}>
                  <RNText
                    style={{
                      color: textPrimary,
                      fontSize: 13,
                      fontWeight: "700",
                    }}
                    numberOfLines={2}
                  >
                    {swap.product
                      ? getDisplayProductName(swap.product)
                      : swap.tip.suggestion}
                  </RNText>
                  <RNText
                    style={{ color: textMuted, fontSize: 11, marginTop: 2 }}
                    numberOfLines={1}
                  >
                    {availabilityLabel(swap.availability, storeLabel)}
                    {swap.tip.reason ? ` · ${swap.tip.reason}` : ""}
                  </RNText>
                </View>
                {busy ? (
                  <ActivityIndicator color={THEME.primaryBright} />
                ) : (
                  <ChevronRight size={16} color={textMuted} strokeWidth={2} />
                )}
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
