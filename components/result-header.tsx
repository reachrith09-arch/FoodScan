import { useRouter } from "expo-router";
import {
  ArrowLeft,
  HeartPulse,
  MessageCircle,
  Share2,
  Star,
} from "lucide-react-native";
import * as React from "react";
import {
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
const ACTION_SIZE = 36;

function HeaderAction({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={{
        width: ACTION_SIZE,
        height: ACTION_SIZE,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {children}
    </Pressable>
  );
}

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
  const { cardBg, border, textPrimary } = useSurface(isDark);
  const iconColor = isDark ? "#ffffff" : THEME.darkGrey;
  const accent = THEME.primaryBright;
  const [fav, setFav] = React.useState(false);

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
  };

  const shareResult = () => {
    const name = getScanResultTitle(display);
    const score = display.analysis?.overallScore ?? 0;
    void Share.share({
      message: `${name} — FoodScan comparison score: ${score}/100. Algorithmic comparison—not a clinical health grade.`,
      title: "FoodScan result",
    });
  };

  const headerTopPad = 8;
  const headerHeight = headerTopPad + ROW_HEIGHT;

  return (
    <View
      style={{
        height: headerHeight,
        paddingTop: headerTopPad,
        paddingHorizontal: 8,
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
          paddingHorizontal: 4,
          minWidth: 0,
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
        <HeaderAction
          label="Log a body reaction"
          onPress={() =>
            router.push({
              pathname: "/reaction",
              params: { scanId: display.id },
            })
          }
        >
          <HeartPulse size={20} color={accent} strokeWidth={2} />
        </HeaderAction>
        <HeaderAction label="Share result" onPress={shareResult}>
          <Share2 size={20} color={iconColor} strokeWidth={2} />
        </HeaderAction>
        <HeaderAction
          label={fav ? "Remove from favorites" : "Save to favorites"}
          onPress={() => void toggleFavorite()}
        >
          <Star
            size={20}
            color={fav ? accent : iconColor}
            fill={fav ? accent : "transparent"}
            strokeWidth={2}
          />
        </HeaderAction>
        {onChatOpen ? (
          <HeaderAction
            label="Ask about this food"
            onPress={() => onChatOpen()}
          >
            <MessageCircle size={20} color={iconColor} strokeWidth={2} />
          </HeaderAction>
        ) : null}
      </View>
    </View>
  );
}
