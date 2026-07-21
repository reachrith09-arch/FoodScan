import { Camera, List, PenLine, ScanBarcode } from "lucide-react-native";
import { Pressable, Text as RNText, View } from "react-native";
import { THEME } from "@/lib/theme";

type Href = "/scanner" | "/photo" | "/label" | "/search";

const TILES: Array<{
  label: string;
  sub: string;
  href: Href;
  icon: typeof Camera;
}> = [
  { label: "Photo", sub: "Snap a meal", href: "/photo", icon: Camera },
  { label: "Search", sub: "Find a food", href: "/search", icon: List },
  { label: "Describe", sub: "Type it in", href: "/label", icon: PenLine },
];

export function AddFoodActions(props: {
  onPick: (href: Href) => void;
  isDark: boolean;
  width: number;
}) {
  const { isDark } = props;
  const tileBg = isDark ? "#121a14" : THEME.white;
  const tileBorder = isDark ? "#243328" : THEME.borderLight;
  const labelColor = isDark ? "#f4f4f5" : THEME.darkGrey;
  const subColor = isDark ? "#8e939b" : THEME.mutedGrey;

  return (
    <View style={{ width: props.width, gap: 12 }}>
      <Pressable
        onPress={() => props.onPick("/scanner")}
        accessibilityRole="button"
        accessibilityLabel="Scan barcode"
        style={{
          borderRadius: 24,
          backgroundColor: THEME.primary,
          padding: 20,
          minHeight: 160,
          justifyContent: "space-between",
          overflow: "hidden",
          shadowColor: THEME.primary,
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: isDark ? 0.4 : 0.3,
          shadowRadius: 16,
          elevation: 8,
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
          <ScanBarcode size={28} color={THEME.white} strokeWidth={2.3} />
        </View>
        <View>
          <RNText
            style={{
              color: THEME.white,
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: -0.4,
            }}
          >
            Scan barcode
          </RNText>
          <RNText
            style={{
              color: "rgba(255,255,255,0.85)",
              fontSize: 14,
              marginTop: 3,
            }}
          >
            Point your camera at any product
          </RNText>
        </View>
      </Pressable>

      <View style={{ flexDirection: "row", gap: 12 }}>
        {TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <Pressable
              key={tile.href}
              onPress={() => props.onPick(tile.href)}
              accessibilityRole="button"
              accessibilityLabel={`${tile.label}. ${tile.sub}`}
              style={{
                flex: 1,
                borderRadius: 20,
                borderWidth: 1,
                borderColor: tileBorder,
                backgroundColor: tileBg,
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
                    ? "rgba(34, 197, 94, 0.16)"
                    : "rgba(21, 128, 61, 0.1)",
                }}
              >
                <Icon size={20} color={THEME.primaryBright} strokeWidth={2.2} />
              </View>
              <View>
                <RNText
                  style={{
                    color: labelColor,
                    fontSize: 15,
                    fontWeight: "700",
                  }}
                  numberOfLines={1}
                >
                  {tile.label}
                </RNText>
                <RNText
                  style={{ color: subColor, fontSize: 11.5, marginTop: 2 }}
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
