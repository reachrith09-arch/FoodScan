import { useRouter } from "expo-router";
import {
  ArrowLeft,
  HeartPulse,
  MessageCircle,
  MoreHorizontal,
  Share2,
  Star,
} from "lucide-react-native";
import * as React from "react";
import {
  Modal,
  Pressable,
  Text as RNText,
  Share,
  useColorScheme,
  View,
} from "react-native";
import { useSurface } from "@/components/ui-surface";
import { getScanResultTitle } from "@/lib/scan-display";
import { addFavorite, isFavorite, removeFavorite } from "@/lib/storage";
import { THEME } from "@/lib/theme";
import type { ScanResult } from "@/types/food";

const ROW_HEIGHT = 44;

export function ResultHeader({
  display,
  title,
  onChatOpen,
}: {
  display: ScanResult;
  title?: string;
  onChatOpen?: () => void;
}) {
  const router = useRouter();
  const isDark = useColorScheme() === "dark";
  const { cardBg, border, textPrimary, textMuted } = useSurface(isDark);
  const iconColor = isDark ? "#ffffff" : THEME.darkGrey;
  const [fav, setFav] = React.useState(false);
  const [menuOpen, setMenuOpen] = React.useState(false);

  React.useEffect(() => {
    if (!display?.id) return;
    isFavorite(display.id).then(setFav);
  }, [display?.id]);

  const toggleFavorite = async () => {
    if (!display) return;
    if (fav) {
      await removeFavorite(display.id);
      setFav(false);
    } else {
      await addFavorite(display);
      setFav(true);
    }
    setMenuOpen(false);
  };

  const analysis = display.analysis;
  const headerTopPad = 8;
  const headerHeight = headerTopPad + ROW_HEIGHT;

  return (
    <>
      <View
        style={{
          height: headerHeight,
          paddingTop: headerTopPad,
          paddingHorizontal: 12,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottomWidth: 1,
          borderBottomColor: border,
          backgroundColor: cardBg,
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
          <ArrowLeft size={22} color={iconColor} strokeWidth={2} />
        </Pressable>
        <View
          style={{
            flex: 1,
            alignItems: title ? "center" : undefined,
            justifyContent: "center",
            paddingHorizontal: 8,
          }}
        >
          {title ? (
            <RNText
              style={{
                color: textPrimary,
                fontSize: 17,
                fontWeight: "700",
              }}
              numberOfLines={1}
            >
              {title}
            </RNText>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center" }}>
          <Pressable
            onPress={() => onChatOpen?.()}
            accessibilityRole="button"
            accessibilityLabel="Ask about this food"
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MessageCircle size={20} color={iconColor} strokeWidth={2} />
          </Pressable>
          <Pressable
            onPress={() => setMenuOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="More actions"
            style={{
              width: 40,
              height: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MoreHorizontal size={20} color={iconColor} strokeWidth={2} />
          </Pressable>
        </View>
      </View>

      <Modal
        visible={menuOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setMenuOpen(false)}
      >
        <Pressable
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "rgba(0,0,0,0.45)",
          }}
          onPress={() => setMenuOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: cardBg,
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              padding: 16,
              borderTopWidth: 1,
              borderColor: border,
            }}
          >
            <RNText
              style={{
                color: textPrimary,
                fontSize: 16,
                fontWeight: "700",
                marginBottom: 8,
              }}
            >
              More
            </RNText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Log a body reaction"
              onPress={() => {
                setMenuOpen(false);
                router.push({
                  pathname: "/reaction",
                  params: { scanId: display.id },
                });
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 14,
                minHeight: 48,
              }}
            >
              <HeartPulse size={20} color={THEME.primaryBright} />
              <RNText style={{ color: textPrimary, fontSize: 16 }}>
                Log a body reaction
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Share result"
              onPress={() => {
                setMenuOpen(false);
                const name = getScanResultTitle(display);
                const score = analysis?.overallScore ?? 0;
                Share.share({
                  message: `${name} — Health score: ${score}/100. Analyzed with FoodScan.`,
                  title: "FoodScan result",
                });
              }}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 14,
                minHeight: 48,
              }}
            >
              <Share2 size={20} color={THEME.primaryBright} />
              <RNText style={{ color: textPrimary, fontSize: 16 }}>
                Share result
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                fav ? "Remove from favorites" : "Save to favorites"
              }
              onPress={() => void toggleFavorite()}
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingVertical: 14,
                minHeight: 48,
              }}
            >
              <Star
                size={20}
                color={fav ? THEME.primaryBright : THEME.primaryBright}
                fill={fav ? THEME.primaryBright : "transparent"}
              />
              <RNText style={{ color: textPrimary, fontSize: 16 }}>
                {fav ? "Remove from favorites" : "Save to favorites"}
              </RNText>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              onPress={() => setMenuOpen(false)}
              style={{
                marginTop: 8,
                alignItems: "center",
                paddingVertical: 12,
                borderRadius: 14,
                borderWidth: 1,
                borderColor: border,
              }}
            >
              <RNText style={{ color: textMuted, fontWeight: "600" }}>
                Cancel
              </RNText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
