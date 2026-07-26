import { Camera, List, PenLine, Receipt, ScanBarcode } from "lucide-react-native";
import { Pressable, Text as RNText, View } from "react-native";
import { THEME } from "@/lib/theme";
import { FONT } from "@/lib/typography";

export type AddFoodHref = "/scanner" | "/photo" | "/label" | "/search" | "/receipt";

const TILES: Array<{
  label: string;
  sub: string;
  href: AddFoodHref;
  icon: typeof Camera;
}> = [
  { label: "Photo", sub: "Snap a meal", href: "/photo", icon: Camera },
  { label: "Receipt", sub: "Score a cart", href: "/receipt", icon: Receipt },
  { label: "Search", sub: "Find a food", href: "/search", icon: List },
  { label: "Describe", sub: "Type it in", href: "/label", icon: PenLine },
];

export function AddFoodActions(props: {
  onPick: (href: AddFoodHref) => void;
  isDark: boolean;
  width: number;
}) {
  const { isDark, onPick, width } = props;
  const tileBg = isDark ? THEME.darkCard : THEME.white;
  const labelColor = isDark ? "#f5f5f7" : THEME.darkGrey;
  const subColor = isDark ? "#8e8e93" : THEME.mutedGrey;
  const tileW = (width - 12) / 2;

  return (
    <View style={{ width, gap: 12 }}>
      <Pressable
        onPress={() => onPick("/scanner")}
        accessibilityRole="button"
        accessibilityLabel="Scan barcode"
        style={{
          borderRadius: 28,
          backgroundColor: THEME.primary,
          padding: 22,
          minHeight: 148,
          justifyContent: "space-between",
          overflow: "hidden",
        }}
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
          <ScanBarcode size={26} color={THEME.white} strokeWidth={2.3} />
        </View>
        <View>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 22,
              fontWeight: "800",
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
      </Pressable>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <Pressable
              key={tile.href}
              onPress={() => onPick(tile.href)}
              accessibilityRole="button"
              accessibilityLabel={`${tile.label}. ${tile.sub}`}
              style={{
                width: tileW,
                borderRadius: 24,
                backgroundColor: tileBg,
                padding: 16,
                minHeight: 108,
                justifyContent: "space-between",
                ...(isDark
                  ? { borderWidth: 1, borderColor: THEME.borderDark }
                  : THEME.shadowCard),
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: isDark
                    ? "rgba(34,197,94,0.16)"
                    : THEME.primaryLight,
                }}
              >
                <Icon size={19} color={THEME.primaryBright} strokeWidth={2.2} />
              </View>
              <View>
                <RNText
                  style={{
                    color: labelColor,
                    fontSize: 15,
                    fontWeight: "700",
                    fontFamily: FONT.bold,
                  }}
                  numberOfLines={1}
                >
                  {tile.label}
                </RNText>
                <RNText
                  style={{
                    color: subColor,
                    fontSize: 12,
                    marginTop: 2,
                    fontFamily: FONT.regular,
                  }}
                  numberOfLines={1}
                >
                  {tile.sub}
                </RNText>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
