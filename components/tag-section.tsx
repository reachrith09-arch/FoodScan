import { ChevronDown, Plus } from "lucide-react-native";
import * as React from "react";
import {
  Modal,
  Pressable,
  Text as RNText,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import { THEME } from "@/lib/theme";

interface TagSectionProps {
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  /** When set, opens a dropdown of presets instead of free typing. Includes Other. */
  options?: readonly string[];
  placeholder?: string;
  optional?: boolean;
  isDark?: boolean;
}

export function TagSection({
  label,
  value,
  onChange,
  options,
  placeholder = "Type and add",
  optional,
  isDark,
}: TagSectionProps) {
  const [input, setInput] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [showOther, setShowOther] = React.useState(false);
  const [otherText, setOtherText] = React.useState("");

  const textPrimary = isDark ? "#f4f4f5" : THEME.darkGrey;
  const textMuted = isDark ? "#a1a1aa" : THEME.mutedGrey;
  const border = isDark ? "#243328" : THEME.borderLight;
  const cardBg = isDark ? "#121a14" : THEME.white;
  const inputBg = isDark ? "#0a0a0a" : "#f7fcf9";

  const normalize = (s: string) => s.trim().toLowerCase();

  const hasItem = (item: string) =>
    value.some((v) => normalize(v) === normalize(item));

  const add = (raw: string) => {
    const t = raw.trim();
    if (!t || hasItem(t)) return;
    onChange([...value, t]);
  };

  const remove = (index: number) => {
    onChange(value.filter((_, i) => i !== index));
  };

  const addFromInput = () => {
    add(input);
    setInput("");
  };

  const addOther = () => {
    add(otherText);
    setOtherText("");
    setShowOther(false);
    setOpen(false);
  };

  const chips = value.length > 0 && (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {value.map((item) => (
        <View
          key={item}
          style={{
            flexDirection: "row",
            alignItems: "center",
            borderRadius: 10,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: isDark
              ? "rgba(34,197,94,0.12)"
              : "rgba(21,128,61,0.08)",
            paddingHorizontal: 10,
            paddingVertical: 6,
          }}
        >
          <RNText
            style={{ color: textPrimary, fontSize: 13, fontWeight: "600" }}
          >
            {item}
          </RNText>
          <Pressable
            onPress={() => remove(value.indexOf(item))}
            accessibilityLabel={`Remove ${item}`}
            hitSlop={8}
            style={{ marginLeft: 6, paddingHorizontal: 2 }}
          >
            <RNText style={{ color: textMuted, fontSize: 16 }}>×</RNText>
          </Pressable>
        </View>
      ))}
    </View>
  );

  // Free-text mode (medications, etc.)
  if (!options) {
    return (
      <View style={{ gap: 8, alignSelf: "stretch" }}>
        <RNText style={{ color: textPrimary, fontSize: 13, fontWeight: "600" }}>
          {label}
          {optional ? " (optional)" : ""}
        </RNText>
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder={placeholder}
          placeholderTextColor={textMuted}
          onSubmitEditing={addFromInput}
          returnKeyType="done"
          style={{
            borderRadius: 14,
            borderWidth: 1,
            borderColor: border,
            backgroundColor: inputBg,
            paddingHorizontal: 14,
            paddingVertical: 12,
            color: textPrimary,
            fontSize: 15,
          }}
        />
        <Pressable
          onPress={addFromInput}
          accessibilityRole="button"
          accessibilityLabel={`Add ${label}`}
          style={{
            alignSelf: "flex-start",
            flexDirection: "row",
            alignItems: "center",
            gap: 6,
            borderRadius: 12,
            borderWidth: 1,
            borderColor: border,
            paddingHorizontal: 12,
            paddingVertical: 8,
          }}
        >
          <Plus size={16} color={textPrimary} />
          <RNText
            style={{ color: textPrimary, fontSize: 14, fontWeight: "600" }}
          >
            Add
          </RNText>
        </Pressable>
        {chips}
      </View>
    );
  }

  // Dropdown + Other mode
  return (
    <View style={{ gap: 8, alignSelf: "stretch" }}>
      <RNText style={{ color: textPrimary, fontSize: 13, fontWeight: "600" }}>
        {label}
        {optional ? " (optional)" : ""}
      </RNText>

      <Pressable
        onPress={() => {
          setShowOther(false);
          setOtherText("");
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel={`Add ${label}`}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          borderRadius: 14,
          borderWidth: 1,
          borderColor: border,
          backgroundColor: inputBg,
          paddingHorizontal: 14,
          paddingVertical: 13,
        }}
      >
        <RNText style={{ color: textMuted, fontSize: 15 }}>
          Select or add…
        </RNText>
        <ChevronDown size={18} color={textMuted} />
      </Pressable>

      {chips}

      <Modal visible={open} transparent animationType="fade">
        <Pressable
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "rgba(0,0,0,0.5)",
          }}
          onPress={() => setOpen(false)}
        >
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              maxHeight: "70%",
              borderTopLeftRadius: 20,
              borderTopRightRadius: 20,
              backgroundColor: cardBg,
              padding: 16,
              paddingBottom: 28,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 12,
              }}
            >
              <RNText
                style={{ color: textPrimary, fontSize: 17, fontWeight: "700" }}
              >
                {label}
              </RNText>
              <Pressable onPress={() => setOpen(false)} hitSlop={8}>
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  Done
                </RNText>
              </Pressable>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 360 }}
            >
              {options.map((opt) => {
                const selected = hasItem(opt);
                return (
                  <Pressable
                    key={opt}
                    onPress={() => {
                      if (selected) {
                        onChange(
                          value.filter((v) => normalize(v) !== normalize(opt)),
                        );
                      } else {
                        add(opt);
                      }
                    }}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      paddingVertical: 13,
                      borderBottomWidth: 1,
                      borderBottomColor: border,
                    }}
                  >
                    <RNText
                      style={{
                        color: textPrimary,
                        fontSize: 15,
                        fontWeight: selected ? "700" : "500",
                      }}
                    >
                      {opt}
                    </RNText>
                    {selected ? (
                      <RNText
                        style={{
                          color: THEME.primaryBright,
                          fontSize: 14,
                          fontWeight: "700",
                        }}
                      >
                        Added
                      </RNText>
                    ) : null}
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => setShowOther(true)}
                style={{
                  paddingVertical: 13,
                  borderBottomWidth: showOther ? 0 : 1,
                  borderBottomColor: border,
                }}
              >
                <RNText
                  style={{
                    color: THEME.primaryBright,
                    fontSize: 15,
                    fontWeight: "600",
                  }}
                >
                  Other…
                </RNText>
              </Pressable>

              {showOther ? (
                <View style={{ gap: 10, paddingTop: 4, paddingBottom: 8 }}>
                  <TextInput
                    value={otherText}
                    onChangeText={setOtherText}
                    placeholder="Type your own…"
                    placeholderTextColor={textMuted}
                    autoFocus
                    onSubmitEditing={addOther}
                    returnKeyType="done"
                    style={{
                      borderRadius: 12,
                      borderWidth: 1,
                      borderColor: border,
                      backgroundColor: inputBg,
                      paddingHorizontal: 12,
                      paddingVertical: 11,
                      color: textPrimary,
                      fontSize: 15,
                    }}
                  />
                  <Pressable
                    onPress={addOther}
                    disabled={!otherText.trim()}
                    style={{
                      alignSelf: "flex-start",
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      backgroundColor: THEME.primary,
                      borderRadius: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      opacity: otherText.trim() ? 1 : 0.5,
                    }}
                  >
                    <Plus size={16} color={THEME.white} />
                    <RNText
                      style={{
                        color: THEME.white,
                        fontSize: 14,
                        fontWeight: "700",
                      }}
                    >
                      Add
                    </RNText>
                  </Pressable>
                </View>
              ) : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
