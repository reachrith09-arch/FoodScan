import { ArrowUp, Crown, X } from "lucide-react-native";
import * as React from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  useColorScheme,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AiThirdPartyConsentPanel } from "@/components/ai-third-party-consent-panel";
import { ChatTypingIndicator } from "@/components/chat-typing-indicator";
import { FoodBuddyMascot } from "@/components/food-buddy-mascot";
import {
  getAiThirdPartySharingConsent,
  isCloudFoodAssistantAvailable,
  setAiThirdPartySharingConsent,
} from "@/lib/ai-third-party-consent";
import { CHATS_PER_QUEST, CHATS_PER_SEAL } from "@/lib/assistant-credits";
import { answerFoodQuestion } from "@/lib/food-assistant";
import { getReactionSummaryForAdvice } from "@/lib/reactions";
import { useSubscription } from "@/lib/revenuecat";
import { THEME } from "@/lib/theme";
import { lockColorSchemeWhile } from "@/lib/theme-preference";
import { FONT } from "@/lib/typography";
import type {
  HealthProfile,
  ProductAnalysis,
  ProductResult,
} from "@/types/food";

const SUGGESTIONS = [
  ["Healthier swaps", "What are some healthier swaps for this product?"],
  ["Is this vegan?", "Is this vegan?"],
  ["How much sugar?", "How much sugar is in this per 100g?"],
  ["Why this score?", "Why is it scored this way?"],
] as const;

const PENDING_REPLY_LABEL = "Writing…";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
};

export function FoodAssistantChat(props: {
  visible: boolean;
  onClose: () => void;
  product?: ProductResult;
  analysis?: ProductAnalysis;
  profile?: HealthProfile | null;
}) {
  const isDark = useColorScheme() === "dark";
  const {
    isPro,
    canUseAssistant,
    bonusChatsRemaining,
    consumeBonusChat,
    showPaywall,
    refresh: refreshSubscription,
  } = useSubscription();
  /** True after a successful paywall close so the chat appears even if context `isPro` lags one frame. */
  const [assistantUnlocked, setAssistantUnlocked] = React.useState(false);
  /** Keep chat UI open for this modal session after the last bonus chat is spent. */
  const [sessionChatAccess, setSessionChatAccess] = React.useState(false);
  const prevVisibleRef = React.useRef(false);
  React.useEffect(() => {
    if (canUseAssistant) setAssistantUnlocked(false);
  }, [canUseAssistant]);
  React.useEffect(() => {
    const opening = props.visible && !prevVisibleRef.current;
    prevVisibleRef.current = props.visible;
    if (!props.visible) {
      setSessionChatAccess(false);
      return;
    }
    if (opening && !canUseAssistant) setAssistantUnlocked(false);
    if (canUseAssistant || assistantUnlocked) setSessionChatAccess(true);
  }, [props.visible, canUseAssistant, assistantUnlocked]);
  const allowAssistant =
    canUseAssistant || assistantUnlocked || sessionChatAccess;
  const usingBonusChats = allowAssistant && !isPro && !assistantUnlocked;
  const needsCloudAssistant = isCloudFoodAssistantAvailable();
  const [assistantConsentReady, setAssistantConsentReady] =
    React.useState(false);
  const [hasAssistantAiConsent, setHasAssistantAiConsent] =
    React.useState(false);
  const [assistantConsentBusy, setAssistantConsentBusy] = React.useState(false);

  React.useEffect(() => {
    if (!props.visible) {
      setAssistantConsentReady(false);
      return;
    }
    if (!allowAssistant) return;
    let cancelled = false;
    void (async () => {
      if (!needsCloudAssistant) {
        if (!cancelled) {
          setHasAssistantAiConsent(true);
          setAssistantConsentReady(true);
        }
        return;
      }
      const c = await getAiThirdPartySharingConsent();
      if (!cancelled) {
        setHasAssistantAiConsent(c);
        setAssistantConsentReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [props.visible, allowAssistant, needsCloudAssistant]);

  // pageSheet Modals can flip useColorScheme to the system theme; lock preference.
  React.useEffect(() => {
    const lock = lockColorSchemeWhile(props.visible);
    return () => lock.dispose();
  }, [props.visible]);

  const handleUnlockPro = React.useCallback(async () => {
    const ok = await showPaywall({ forceShow: true });
    await refreshSubscription();
    if (ok) setAssistantUnlocked(true);
  }, [showPaywall, refreshSubscription]);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [draft, setDraft] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const scrollRef = React.useRef<ScrollView>(null);
  const productKey = props.product?.code ?? "unknown";

  // Pick up to 5 real ingredients from the product to show as quick-ask chips
  const quickIngredients = React.useMemo(() => {
    const raw =
      props.product?.ingredients_text_en ??
      props.product?.ingredients_text ??
      "";
    if (!raw) return [];
    const junk = /\b(group|international|ltd|llc|inc\.?|corp|gmbh|wacool)\b/i;
    return raw
      .split(/[,;]+/)
      .map((s: string) =>
        s
          .trim()
          .replace(/^\s*[_\-•*]+\s*/, "")
          .replace(/\s*\(.*?\)/g, "")
          .trim(),
      )
      .map((s: string) => s.replace(/\bholesterol\b/gi, "cholesterol"))
      .filter(
        (s: string) =>
          s.length >= 3 &&
          s.length <= 40 &&
          !/^\d/.test(s) &&
          !junk.test(s) &&
          s.split(/\s+/).length <= 6,
      )
      .slice(0, 6);
  }, [props.product]);

  const insets = useSafeAreaInsets();
  const pageBg = isDark ? THEME.darkBg : THEME.bgLightTop;
  const surface = isDark ? THEME.darkCard : THEME.white;
  const textPrimary = isDark ? "#f5f5f7" : THEME.darkGrey;
  const textMuted = isDark ? "#8e8e93" : THEME.mutedGrey;
  const hairline = isDark ? THEME.borderDark : "#ebebeb";
  const showStarterChips = messages.length <= 1 && !sending;

  React.useEffect(() => {
    if (!props.visible) return;
    // New product → reset chat.
    setDraft("");
    setMessages([
      {
        id: `m0-${productKey}`,
        role: "assistant",
        text: "Hey — I’m Sprout. Ask about ingredients, nutrition, diet fit, or healthier swaps for this product.",
      },
    ]);
  }, [props.visible, productKey]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: intentionally scroll when `messages` updates
  React.useEffect(() => {
    // Auto-scroll to bottom when messages change (including same-length reply updates).
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }, [messages]);

  const send = async () => {
    const q = draft.trim();
    if (!q || sending) return;
    if (!isPro && !assistantUnlocked && bonusChatsRemaining <= 0) {
      void handleUnlockPro();
      return;
    }
    const chatHistory = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .filter(
        (m) =>
          !/^(Thinking|Writing)…$/.test(m.text) &&
          m.text !== PENDING_REPLY_LABEL,
      )
      .slice(-14)
      .map((m) => ({ role: m.role, content: m.text }));
    setDraft("");
    setSending(true);
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: q,
    };
    const pendingId = `a-${Date.now()}`;
    setMessages((m) => [
      ...m,
      userMsg,
      { id: pendingId, role: "assistant", text: PENDING_REPLY_LABEL },
    ]);
    try {
      let reactionSummary: string | undefined;
      try {
        reactionSummary = (await getReactionSummaryForAdvice()) || undefined;
      } catch {
        reactionSummary = undefined;
      }
      const a = await answerFoodQuestion({
        question: q,
        chatHistory,
        product: props.product,
        analysis: props.analysis,
        profile: props.profile ?? null,
        reactionSummary,
      });
      if (!isPro && !assistantUnlocked) {
        await consumeBonusChat();
      }
      setMessages((m) =>
        m.map((msg) => (msg.id === pendingId ? { ...msg, text: a } : msg)),
      );
    } catch {
      setMessages((m) =>
        m.map((msg) =>
          msg.id === pendingId
            ? {
                ...msg,
                text: "Sorry — I couldn’t reach the assistant right now. Try again.",
              }
            : msg,
        ),
      );
    } finally {
      setSending(false);
    }
  };

  const canSend = draft.trim().length > 0 && !sending;

  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      onRequestClose={props.onClose}
      presentationStyle="pageSheet"
    >
      <View style={{ flex: 1, backgroundColor: pageBg }}>
        <View
          style={{
            paddingTop: Math.max(insets.top, 12),
            paddingHorizontal: 16,
            paddingBottom: 14,
            backgroundColor: surface,
            borderBottomWidth: 1,
            borderBottomColor: hairline,
            flexDirection: "row",
            alignItems: "center",
            gap: 12,
          }}
        >
          <View
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: isDark
                ? "rgba(34,197,94,0.16)"
                : THEME.primaryLight,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <FoodBuddyMascot size={34} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <RNText
              style={{
                color: textPrimary,
                fontSize: 18,
                fontWeight: "800",
                fontFamily: FONT.bold,
              }}
            >
              Sprout
            </RNText>
            <RNText
              style={{
                color: textMuted,
                fontSize: 12,
                marginTop: 2,
                fontFamily: FONT.regular,
              }}
              numberOfLines={1}
            >
              {usingBonusChats
                ? `${bonusChatsRemaining} bonus chat${bonusChatsRemaining === 1 ? "" : "s"} left · Not medical advice`
                : "Food guide · Not medical advice"}
            </RNText>
          </View>
          <Pressable
            onPress={props.onClose}
            accessibilityRole="button"
            accessibilityLabel="Close"
            hitSlop={10}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: isDark ? "#2c2c2e" : "#f2f2f2",
            }}
          >
            <X size={18} color={textMuted} strokeWidth={2.4} />
          </Pressable>
        </View>

        {!allowAssistant ? (
          <View
            style={{
              flex: 1,
              alignItems: "center",
              justifyContent: "center",
              padding: 32,
            }}
          >
            <FoodBuddyMascot size={64} animate={false} />
            <View style={{ marginTop: 12 }}>
              <Crown size={36} color={THEME.primary} strokeWidth={2} />
            </View>
            <RNText
              style={{
                fontSize: 20,
                fontWeight: "800",
                fontFamily: FONT.bold,
                color: textPrimary,
                marginTop: 20,
                textAlign: "center",
              }}
            >
              Ask Sprout with Pro — or earn chats
            </RNText>
            <RNText
              style={{
                fontSize: 14,
                fontFamily: FONT.regular,
                color: textMuted,
                marginTop: 8,
                textAlign: "center",
                lineHeight: 20,
              }}
            >
              Earn chats from quests (+{CHATS_PER_QUEST}) or seals (+
              {CHATS_PER_SEAL}), or unlock FoodScan Pro for unlimited.
            </RNText>
            <Pressable
              onPress={() => {
                void handleUnlockPro();
              }}
              style={{
                marginTop: 24,
                backgroundColor: "#15803d",
                paddingVertical: 14,
                paddingHorizontal: 32,
                borderRadius: 16,
              }}
            >
              <RNText
                style={{
                  color: "#fff",
                  fontSize: 16,
                  fontWeight: "700",
                  fontFamily: FONT.bold,
                }}
              >
                Unlock Pro
              </RNText>
            </Pressable>
          </View>
        ) : !assistantConsentReady ? (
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
        ) : needsCloudAssistant && !hasAssistantAiConsent ? (
          <AiThirdPartyConsentPanel
            variant="assistant"
            isDark={isDark}
            busy={assistantConsentBusy}
            onDecline={props.onClose}
            onAgree={async () => {
              setAssistantConsentBusy(true);
              try {
                await setAiThirdPartySharingConsent(true);
                setHasAssistantAiConsent(true);
              } finally {
                setAssistantConsentBusy(false);
              }
            }}
          />
        ) : (
          <>
            <ScrollView
              ref={scrollRef}
              style={{ flex: 1, backgroundColor: pageBg }}
              contentContainerStyle={{
                paddingHorizontal: 16,
                paddingTop: 18,
                paddingBottom: 20,
                gap: 12,
              }}
              keyboardShouldPersistTaps="handled"
            >
              {messages.map((m) => {
                const isPending =
                  m.role === "assistant" && m.text === PENDING_REPLY_LABEL;
                if (isPending) {
                  return (
                    <View
                      key={m.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "flex-end",
                        gap: 8,
                        alignSelf: "flex-start",
                        maxWidth: "92%",
                      }}
                    >
                      <FoodBuddyMascot size={32} />
                      <ChatTypingIndicator
                        dotColor={isDark ? "#a3a3a3" : THEME.primaryBright}
                        pillBg={surface}
                        borderColor={hairline}
                      />
                    </View>
                  );
                }
                if (m.role === "assistant") {
                  return (
                    <View
                      key={m.id}
                      style={{
                        flexDirection: "row",
                        alignItems: "flex-start",
                        gap: 8,
                        alignSelf: "flex-start",
                        maxWidth: "92%",
                      }}
                    >
                      <View style={{ marginTop: 2 }}>
                        <FoodBuddyMascot size={32} animate={false} />
                      </View>
                      <View
                        style={{
                          flexShrink: 1,
                          backgroundColor: surface,
                          borderRadius: 20,
                          borderTopLeftRadius: 6,
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          ...(isDark
                            ? { borderWidth: 1, borderColor: hairline }
                            : THEME.shadowCard),
                        }}
                      >
                        <RNText
                          style={{
                            color: textPrimary,
                            fontSize: 15,
                            lineHeight: 22,
                            fontFamily: FONT.regular,
                          }}
                        >
                          {m.text}
                        </RNText>
                      </View>
                    </View>
                  );
                }
                return (
                  <View
                    key={m.id}
                    style={{
                      alignSelf: "flex-end",
                      maxWidth: "85%",
                      backgroundColor: "#15803d",
                      borderRadius: 20,
                      borderTopRightRadius: 6,
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                    }}
                  >
                    <RNText
                      style={{
                        color: "#ffffff",
                        fontSize: 15,
                        lineHeight: 22,
                        fontFamily: FONT.regular,
                      }}
                    >
                      {m.text}
                    </RNText>
                  </View>
                );
              })}

              {showStarterChips ? (
                <View style={{ marginTop: 8, gap: 10 }}>
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={{ gap: 8, paddingRight: 8 }}
                  >
                    {SUGGESTIONS.map(([label, fill]) => (
                      <Pressable
                        key={label}
                        onPress={() => setDraft(fill)}
                        style={{
                          borderRadius: 999,
                          backgroundColor: isDark
                            ? "rgba(34,197,94,0.14)"
                            : THEME.primaryLight,
                          paddingHorizontal: 14,
                          paddingVertical: 10,
                        }}
                      >
                        <RNText
                          style={{
                            color: isDark
                              ? THEME.primaryBright
                              : THEME.primary,
                            fontSize: 13,
                            fontWeight: "700",
                            fontFamily: FONT.bold,
                          }}
                        >
                          {label}
                        </RNText>
                      </Pressable>
                    ))}
                  </ScrollView>

                  {quickIngredients.length > 0 ? (
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={{ gap: 8, paddingRight: 8 }}
                    >
                      {quickIngredients.map((ing: string) => (
                        <Pressable
                          key={ing}
                          onPress={() => setDraft(`What is ${ing}?`)}
                          style={{
                            borderRadius: 999,
                            backgroundColor: surface,
                            paddingHorizontal: 12,
                            paddingVertical: 9,
                            borderWidth: 1,
                            borderColor: hairline,
                          }}
                        >
                          <RNText
                            style={{
                              color: textPrimary,
                              fontSize: 13,
                              fontWeight: "600",
                              fontFamily: FONT.semibold,
                            }}
                          >
                            {ing}
                          </RNText>
                        </Pressable>
                      ))}
                    </ScrollView>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>

            <KeyboardAvoidingView
              behavior={Platform.OS === "ios" ? "padding" : undefined}
              keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
            >
              <View
                style={{
                  borderTopWidth: 1,
                  borderTopColor: hairline,
                  backgroundColor: surface,
                  paddingHorizontal: 14,
                  paddingTop: 12,
                  paddingBottom: Math.max(insets.bottom, 12),
                }}
              >
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "flex-end",
                    gap: 10,
                    backgroundColor: isDark ? "#2c2c2e" : "#f2f2f2",
                    borderRadius: 24,
                    paddingLeft: 16,
                    paddingRight: 6,
                    paddingVertical: 6,
                    minHeight: 52,
                  }}
                >
                  <TextInput
                    value={draft}
                    onChangeText={setDraft}
                    placeholder="Ask about this product…"
                    placeholderTextColor={textMuted}
                    onSubmitEditing={() => {
                      if (canSend) void send();
                    }}
                    returnKeyType="send"
                    multiline
                    style={{
                      flex: 1,
                      color: textPrimary,
                      fontSize: 16,
                      fontFamily: FONT.regular,
                      paddingTop: Platform.OS === "ios" ? 10 : 8,
                      paddingBottom: Platform.OS === "ios" ? 10 : 8,
                      maxHeight: 110,
                    }}
                  />
                  <Pressable
                    onPress={() => void send()}
                    disabled={!canSend}
                    accessibilityRole="button"
                    accessibilityLabel="Send"
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: canSend ? "#15803d" : hairline,
                      marginBottom: 1,
                    }}
                  >
                    {sending ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <ArrowUp
                        size={20}
                        color={canSend ? "#fff" : textMuted}
                        strokeWidth={2.6}
                      />
                    )}
                  </Pressable>
                </View>
              </View>
            </KeyboardAvoidingView>
          </>
        )}
      </View>
    </Modal>
  );
}
