import * as React from "react";
import {
  Alert,
  AppState,
  type AppStateStatus,
  NativeModules,
  Platform,
  TurboModuleRegistry,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Purchases, {
  type CustomerInfo,
  type PurchasesOffering,
  type PurchasesPackage,
  LOG_LEVEL,
} from "react-native-purchases";
import RevenueCatUI, { PAYWALL_RESULT } from "react-native-purchases-ui";
import Constants from "expo-constants";
import { env } from "@/env";
import {
  consumeBonusAssistantChat,
  getBonusAssistantChats,
  subscribeBonusAssistantChats,
} from "@/lib/assistant-credits";

/** Diagnostic probe only; do not gate init on this (New Architecture may not populate it). */
function probeRevenueCatNativeModule(): boolean {
  return (
    NativeModules.RNPurchases != null ||
    TurboModuleRegistry.get("RNPurchases" as any) != null
  );
}

const DEFAULT_ENTITLEMENT_ID = "FoodScan Pro";
const FREE_DAILY_SCANS = 5;

function resolveEntitlementId(): string {
  return (
    env.EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID?.trim() ||
    (Constants.expoConfig?.extra as Record<string, string> | undefined)?.revenueCatEntitlementId?.trim() ||
    DEFAULT_ENTITLEMENT_ID
  );
}

/**
 * Validate the public SDK key. Secret `sk_` keys and wrong-platform keys cause
 * opaque "purchases not available" / offerings failures for users.
 */
export function validateRevenueCatApiKey(
  apiKey: string,
  platform: string = Platform.OS,
): string | null {
  const k = apiKey.trim();
  if (!k) return "RevenueCat API key is missing.";
  if (k.startsWith("sk_")) {
    return "Use the public SDK key (appl_… / goog_…), not the secret sk_ key from RevenueCat.";
  }
  if (platform === "ios" && k.startsWith("goog_")) {
    return "This iOS build needs an appl_… RevenueCat API key (not goog_…).";
  }
  if (platform === "android" && k.startsWith("appl_")) {
    return "This Android build needs a goog_… RevenueCat API key (not appl_…).";
  }
  if (
    !k.startsWith("appl_") &&
    !k.startsWith("goog_") &&
    !k.startsWith("test_")
  ) {
    return "RevenueCat API key looks invalid. Expected appl_… (iOS) or goog_… (Android).";
  }
  return null;
}

function isLikelyNetworkError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("network") ||
    m.includes("timed out") ||
    m.includes("timeout") ||
    m.includes("offline") ||
    m.includes("internet") ||
    m.includes("unreachable") ||
    m.includes("connection")
  );
}

/** Dev only: env flag treats user as Pro without a RevenueCat purchase. */
function isDevFoodscanProBypass(): boolean {
  if (!__DEV__) return false;
  const v = env.EXPO_PUBLIC_DEV_UNLOCK_PRO?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function pickPaywallOffering(
  offerings: Awaited<ReturnType<typeof Purchases.getOfferings>>,
  preferredId: string | undefined,
): PurchasesOffering | null {
  const id = preferredId?.trim();
  if (id && offerings.all[id]) {
    return offerings.all[id];
  }
  return offerings.current ?? null;
}

/**
 * True if the user should get Pro access for this app build.
 * - Matches configured entitlement id (exact + case-insensitive) on `entitlements.active`
 * - Falls back to `entitlements.all` when an entitlement is active but omitted from `active` (verification edge cases)
 * - If exactly one entitlement is active and the id still does not match, unlock anyway (typical single-SKU apps
 *   where EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID does not match the RevenueCat dashboard identifier)
 */
export function entitlementUnlocked(
  info: CustomerInfo,
  entitlementId: string,
): boolean {
  const active = info.entitlements.active;
  const all = info.entitlements.all;

  const matchesConfigured = (map: typeof active): boolean => {
    if (map[entitlementId]?.isActive) return true;
    const want = entitlementId.toLowerCase();
    for (const key of Object.keys(map)) {
      if (key.toLowerCase() === want && map[key]?.isActive) return true;
    }
    return false;
  };

  if (matchesConfigured(active)) return true;
  if (matchesConfigured(all)) return true;

  const activeKeys = Object.keys(active);
  if (activeKeys.length === 1 && active[activeKeys[0]]?.isActive) {
    if (
      __DEV__ &&
      activeKeys[0] !== entitlementId &&
      activeKeys[0].toLowerCase() !== entitlementId.toLowerCase()
    ) {
      console.warn(
        "[RevenueCat] Pro unlocked via your only active entitlement",
        `"${activeKeys[0]}".`,
        `Set EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID="${activeKeys[0]}" to match the dashboard.`,
      );
    }
    return true;
  }

  return false;
}

/** StoreKit often lags PAYWALL_RESULT — give it enough time before falling back. */
const POST_PURCHASE_SYNC_ATTEMPTS = 16;
const POST_PURCHASE_SYNC_DELAY_MS = 400;

/**
 * StoreKit / Test Store can lag behind PAYWALL_RESULT; poll until CustomerInfo shows the entitlement.
 */
export async function syncCustomerInfoUntilEntitlementActive(
  entitlementId: string,
  applyInfo: (info: CustomerInfo) => void,
): Promise<CustomerInfo> {
  if (Purchases == null) {
    throw new Error("Purchases not configured");
  }
  const pull = async (): Promise<CustomerInfo> => {
    try {
      await Purchases.invalidateCustomerInfoCache();
    } catch {
      /* ignore */
    }
    const next = await Purchases.getCustomerInfo();
    applyInfo(next);
    return next;
  };

  let info = await pull();
  if (entitlementUnlocked(info, entitlementId)) return info;

  try {
    const { customerInfo } = await Purchases.syncPurchasesForResult();
    applyInfo(customerInfo);
    info = customerInfo;
    if (entitlementUnlocked(info, entitlementId)) return info;
  } catch {
    /* ignore */
  }

  for (let i = 0; i < POST_PURCHASE_SYNC_ATTEMPTS; i++) {
    await new Promise((r) => setTimeout(r, POST_PURCHASE_SYNC_DELAY_MS));
    info = await pull();
    if (entitlementUnlocked(info, entitlementId)) return info;
  }

  return info;
}
const SCAN_COUNT_KEY = "DAILY_SCAN_COUNT";
const SCAN_DATE_KEY = "DAILY_SCAN_DATE";
/** Last known Pro state; used for optimistic UI before RC finishes on cold start (overwritten by CustomerInfo). */
const PRO_UNLOCKED_CACHE_KEY = "REVENUECAT_PRO_UNLOCKED";

/** Local calendar day (not UTC) so free scans reset at the user's midnight. */
function getTodayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

interface SubscriptionContextValue {
  isPro: boolean;
  loading: boolean;
  /** Number of scans used today (free tier only) */
  scansUsedToday: number;
  /** How many free scans remain today */
  freeScansRemaining: number;
  /** Bonus AI chats earned from quests/seals (free tier). */
  bonusChatsRemaining: number;
  /** Spend one bonus chat after a successful free-tier reply. */
  consumeBonusChat: () => Promise<boolean>;
  /** Record a scan. Returns true if allowed, false if paywall should show. */
  recordScan: () => Promise<boolean>;
  /** Check if the user can scan (pro or has free scans left) */
  canScan: boolean;
  /** Pro, or free user with bonus chats remaining */
  canUseAssistant: boolean;
  /** Present the native RevenueCat paywall. Returns true if a purchase was made. Set forceShow to always display (for testing). */
  showPaywall: (options?: { forceShow?: boolean }) => Promise<boolean>;
  /** Restore purchases. Returns true if Pro is active after restore. */
  restorePurchases: () => Promise<boolean>;
  /** Available packages for purchase */
  packages: PurchasesPackage[];
  /** Purchase a specific package */
  purchasePackage: (pkg: PurchasesPackage) => Promise<boolean>;
  /** Refresh subscription state */
  refresh: () => Promise<void>;
  /** True when RevenueCat native module is available (dev/production build). False in Expo Go. */
  purchasesAvailable: boolean;
  /** Why the paywall may be unavailable (API key, native init). For settings / paywall-test UX. */
  revenueCatDiagnostic: {
    apiKeyConfigured: boolean;
    nativeModuleDetected: boolean;
    lastInitError: string | null;
    /** e.g. wrong iOS/Android key, no offerings in dashboard — paywall may still load without packages */
    lastOfferingsError: string | null;
  };
  /**
   * Offering used for RevenueCat Paywalls (dashboard template). Null until offerings load.
   * Set EXPO_PUBLIC_REVENUECAT_OFFERING_ID to target a non-current offering.
   */
  paywallOffering: PurchasesOffering | null;
  /** Entitlement identifier used for Pro gating (must match RevenueCat dashboard). */
  entitlementId: string;
  /**
   * Apply CustomerInfo from Paywall / purchase callbacks immediately so `isPro` updates
   * before the next `getCustomerInfo` round-trip (avoids racing `router.back()`).
   */
  applyCustomerInfo: (info: CustomerInfo) => void;
  /**
   * __DEV__ only: `Purchases.logOut()` (new anonymous RevenueCat user) + clear local Pro cache.
   * Does not cancel an Apple subscription; use Sandbox Settings → Subscriptions if StoreKit says “already subscribed”.
   */
  resetPurchasesForTesting: () => Promise<void>;
}

const SubscriptionContext = React.createContext<SubscriptionContextValue | null>(
  null,
);

async function getDailyScanCount(): Promise<{
  count: number;
  date: string;
}> {
  try {
    const [countRaw, dateRaw] = await Promise.all([
      AsyncStorage.getItem(SCAN_COUNT_KEY),
      AsyncStorage.getItem(SCAN_DATE_KEY),
    ]);
    const today = getTodayDateString();
    if (dateRaw !== today) {
      return { count: 0, date: today };
    }
    return { count: Number.parseInt(countRaw ?? "0", 10), date: today };
  } catch {
    return { count: 0, date: getTodayDateString() };
  }
}

async function incrementDailyScanCount(): Promise<number> {
  const today = getTodayDateString();
  const { count, date } = await getDailyScanCount();
  const newCount = date === today ? count + 1 : 1;
  await Promise.all([
    AsyncStorage.setItem(SCAN_COUNT_KEY, String(newCount)),
    AsyncStorage.setItem(SCAN_DATE_KEY, today),
  ]);
  return newCount;
}

export function SubscriptionProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [isPro, setIsPro] = React.useState(false);
  /** Kept in sync inside `checkEntitlement` so async callers (e.g. after `showPaywall`) see Pro immediately without waiting for a re-render. */
  const isProRef = React.useRef(false);
  const revenueCatConfiguredRef = React.useRef(false);
  /** Avoid repeated Purchases.setAttributes calls for the same Pro state. */
  const lastRegisteredProRef = React.useRef<boolean | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [scansUsedToday, setScansUsedToday] = React.useState(0);
  const [bonusChatsRemaining, setBonusChatsRemaining] = React.useState(0);
  const [packages, setPackages] = React.useState<PurchasesPackage[]>([]);
  const [paywallOffering, setPaywallOffering] = React.useState<PurchasesOffering | null>(null);
  const [nativeAvailable, setNativeAvailable] = React.useState(false);
  const [revenueCatDiagnostic, setRevenueCatDiagnostic] = React.useState({
    apiKeyConfigured: false,
    nativeModuleDetected: false,
    lastInitError: null as string | null,
    lastOfferingsError: null as string | null,
  });

  const entitlementId = React.useMemo(() => resolveEntitlementId(), []);

  const checkEntitlement = React.useCallback(
    (info: CustomerInfo) => {
      const unlocked =
        entitlementUnlocked(info, entitlementId) || isDevFoodscanProBypass();
      if (__DEV__ && !unlocked && Object.keys(info.entitlements.active).length > 0) {
        console.warn(
          "[RevenueCat] No Pro unlock for entitlement",
          `"${entitlementId}".`,
          "Active keys:",
          Object.keys(info.entitlements.active),
          "— set EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID to match Product catalog → Entitlements in RevenueCat.",
        );
      }
      isProRef.current = unlocked;
      setIsPro(unlocked);
      void AsyncStorage.setItem(PRO_UNLOCKED_CACHE_KEY, unlocked ? "1" : "0").catch(() => {});
      if (Purchases != null && lastRegisteredProRef.current !== unlocked) {
        lastRegisteredProRef.current = unlocked;
        void Purchases.setAttributes({
          pro_subscriber: unlocked ? "true" : "false",
        }).catch(() => {});
      }
      return unlocked;
    },
    [entitlementId],
  );

  const applyCustomerInfo = React.useCallback(
    (info: CustomerInfo) => {
      checkEntitlement(info);
    },
    [checkEntitlement],
  );

  React.useEffect(() => {
    if (isDevFoodscanProBypass()) {
      isProRef.current = true;
      setIsPro(true);
      return;
    }
    void AsyncStorage.getItem(PRO_UNLOCKED_CACHE_KEY).then((v) => {
      if (v !== "1" || revenueCatConfiguredRef.current) return;
      isProRef.current = true;
      setIsPro(true);
    });
  }, []);

  const initRC = React.useCallback(async () => {
    const apiKey =
      env.EXPO_PUBLIC_REVENUECAT_API_KEY ||
      (Constants.expoConfig?.extra as Record<string, string> | undefined)?.revenueCatApiKey ||
      "";
    const extraKeyPresent = Boolean(
      (Constants.expoConfig?.extra as Record<string, string> | undefined)?.revenueCatApiKey,
    );
    const nativeProbe = probeRevenueCatNativeModule();
    setRevenueCatDiagnostic({
      apiKeyConfigured: Boolean(apiKey),
      nativeModuleDetected: nativeProbe,
      lastInitError: null,
      lastOfferingsError: null,
    });
    if (__DEV__) {
      console.log("[RevenueCat] init diagnostic:", {
        apiKeyConfigured: Boolean(apiKey),
        envKeyPresent: Boolean(env.EXPO_PUBLIC_REVENUECAT_API_KEY),
        extraRevenueCatApiKeyPresent: extraKeyPresent,
        nativeModuleDetected: nativeProbe,
        platform: Platform.OS,
      });
    }
    if (!apiKey) {
      revenueCatConfiguredRef.current = true;
      const msg = "RevenueCat API key is missing.";
      setRevenueCatDiagnostic((d) => ({ ...d, lastInitError: msg }));
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
      } else {
        void AsyncStorage.removeItem(PRO_UNLOCKED_CACHE_KEY).catch(() => {});
        isProRef.current = false;
        setIsPro(false);
      }
      setLoading(false);
      return;
    }

    const keyError = validateRevenueCatApiKey(apiKey, Platform.OS);
    if (keyError) {
      revenueCatConfiguredRef.current = true;
      setRevenueCatDiagnostic((d) => ({
        ...d,
        apiKeyConfigured: true,
        lastInitError: keyError,
      }));
      if (__DEV__) console.warn("[RevenueCat]", keyError);
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
      } else {
        void AsyncStorage.removeItem(PRO_UNLOCKED_CACHE_KEY).catch(() => {});
        isProRef.current = false;
        setIsPro(false);
      }
      setLoading(false);
      return;
    }

    if (Platform.OS !== "ios" && Platform.OS !== "android") {
      revenueCatConfiguredRef.current = true;
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
      }
      setLoading(false);
      return;
    }
    const RC = Purchases;
    if (RC == null) {
      revenueCatConfiguredRef.current = true;
      const msg =
        "RevenueCat native module is not loaded. Rebuild with pnpm ios / pnpm android (not Expo Go).";
      setRevenueCatDiagnostic((d) => ({ ...d, lastInitError: msg }));
      if (__DEV__) {
        console.warn("[RevenueCat]", msg);
      }
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
      }
      setLoading(false);
      return;
    }
    try {
      // DEBUG spams LogBox on offerings 404 (wrong platform key / empty project).
      RC.setLogLevel(__DEV__ ? LOG_LEVEL.WARN : LOG_LEVEL.ERROR);
      RC.configure({ apiKey });
      const info = await RC.getCustomerInfo();
      revenueCatConfiguredRef.current = true;
      checkEntitlement(info);
      setNativeAvailable(true);
      try {
        const offerings = await RC.getOfferings();
        const offering = pickPaywallOffering(
          offerings,
          env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID ||
            (Constants.expoConfig?.extra as Record<string, string> | undefined)?.revenueCatOfferingId,
        );
        setPaywallOffering(offering);
        setRevenueCatDiagnostic((d) => ({ ...d, lastOfferingsError: null }));
        if (offering?.availablePackages?.length) {
          setPackages(offering.availablePackages);
        } else if (offerings.current?.availablePackages) {
          setPackages(offerings.current.availablePackages);
        } else {
          setRevenueCatDiagnostic((d) => ({
            ...d,
            lastOfferingsError:
              "No packages in the current offering. Attach products + a Paywall in the RevenueCat dashboard.",
          }));
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setRevenueCatDiagnostic((d) => ({ ...d, lastOfferingsError: msg }));
      }
    } catch (e) {
      revenueCatConfiguredRef.current = true;
      const msg = e instanceof Error ? e.message : String(e);
      setRevenueCatDiagnostic((d) => ({ ...d, lastInitError: msg }));
      if (__DEV__) {
        console.error("[RevenueCat] configure / getCustomerInfo failed:", e);
      }
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
      } else if (!isLikelyNetworkError(msg)) {
        // Config/auth errors: don't leave a stale optimistic Pro unlock.
        void AsyncStorage.removeItem(PRO_UNLOCKED_CACHE_KEY).catch(() => {});
        isProRef.current = false;
        setIsPro(false);
      }
      // Network errors: keep optimistic Pro cache so offline reinstalls still work.
    } finally {
      setLoading(false);
    }
  }, [checkEntitlement]);

  React.useEffect(() => {
    initRC();
  }, [initRC]);

  React.useEffect(() => {
    getDailyScanCount().then(({ count }) => setScansUsedToday(count));
  }, []);

  // Sync subscription when RevenueCat sends customer info updates (purchase elsewhere, renewal, etc.)
  React.useEffect(() => {
    if (!nativeAvailable || Purchases == null) return;
    const listener = (info: CustomerInfo) => {
      checkEntitlement(info);
    };
    Purchases.addCustomerInfoUpdateListener(listener);
    return () => {
      Purchases.removeCustomerInfoUpdateListener(listener);
    };
  }, [nativeAvailable, checkEntitlement]);

  const reloadOfferingsOnly = React.useCallback(async () => {
    if (!nativeAvailable || Purchases == null) return;
    try {
      const offerings = await Purchases.getOfferings();
      const offering = pickPaywallOffering(
        offerings,
        env.EXPO_PUBLIC_REVENUECAT_OFFERING_ID ||
          (Constants.expoConfig?.extra as Record<string, string> | undefined)?.revenueCatOfferingId,
      );
      setPaywallOffering(offering);
      setRevenueCatDiagnostic((d) => ({ ...d, lastOfferingsError: null }));
      if (offering?.availablePackages?.length) {
        setPackages(offering.availablePackages);
      } else if (offerings.current?.availablePackages) {
        setPackages(offerings.current.availablePackages);
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setRevenueCatDiagnostic((d) => ({ ...d, lastOfferingsError: msg }));
    }
  }, [nativeAvailable]);

  const refreshBonusChats = React.useCallback(async () => {
    setBonusChatsRemaining(await getBonusAssistantChats());
  }, []);

  React.useEffect(() => {
    void refreshBonusChats();
    return subscribeBonusAssistantChats((n) => setBonusChatsRemaining(n));
  }, [refreshBonusChats]);

  const refresh = React.useCallback(async () => {
    if (!nativeAvailable || Purchases == null) {
      await refreshBonusChats();
      return;
    }
    try {
      await Purchases.invalidateCustomerInfoCache();
    } catch {
      // ignore
    }
    try {
      const info = await Purchases.getCustomerInfo();
      checkEntitlement(info);
    } catch {
      // ignore
    }
    await reloadOfferingsOnly();
    const { count } = await getDailyScanCount();
    setScansUsedToday(count);
    await refreshBonusChats();
  }, [checkEntitlement, nativeAvailable, reloadOfferingsOnly, refreshBonusChats]);

  // Sync when app comes to foreground (user may have purchased on web or another device)
  React.useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      if (nextState === "active") {
        refresh();
      }
    });
    return () => sub.remove();
  }, [refresh]);

  const freeScansRemaining = Math.max(0, FREE_DAILY_SCANS - scansUsedToday);
  const canScan = isPro || freeScansRemaining > 0;
  const canUseAssistant = isPro || bonusChatsRemaining > 0;

  const consumeBonusChat = React.useCallback(async (): Promise<boolean> => {
    if (isProRef.current) return true;
    const ok = await consumeBonusAssistantChat();
    if (ok) setBonusChatsRemaining(await getBonusAssistantChats());
    return ok;
  }, []);

  const recordScan = React.useCallback(async (): Promise<boolean> => {
    if (isProRef.current) return true;
    const { count } = await getDailyScanCount();
    if (count >= FREE_DAILY_SCANS) {
      setScansUsedToday(count);
      return false;
    }
    const newCount = await incrementDailyScanCount();
    setScansUsedToday(newCount);
    return true;
  }, []);

  const showPaywall = React.useCallback(
    async (options?: { forceShow?: boolean }): Promise<boolean> => {
      if (isDevFoodscanProBypass()) {
        isProRef.current = true;
        setIsPro(true);
        return true;
      }
      if (!nativeAvailable || Purchases == null) {
        const detail =
          revenueCatDiagnostic.lastInitError ||
          (!revenueCatDiagnostic.apiKeyConfigured
            ? "RevenueCat API key is not configured for this build."
            : "Use a development or production build (not Expo Go) with RevenueCat linked.");
        Alert.alert("Purchases not available", detail);
        return false;
      }
      // Refresh offerings if we previously failed to load packages.
      if (
        !paywallOffering?.availablePackages?.length &&
        packages.length === 0
      ) {
        await reloadOfferingsOnly();
      }
      try {
        const paywallParams = paywallOffering ? { offering: paywallOffering } : {};
        const result = options?.forceShow
          ? await RevenueCatUI.presentPaywall({
              ...paywallParams,
              displayCloseButton: true,
            })
          : await RevenueCatUI.presentPaywallIfNeeded({
              requiredEntitlementIdentifier: entitlementId,
              ...paywallParams,
              displayCloseButton: true,
            });

        if (result === PAYWALL_RESULT.CANCELLED) {
          await refresh();
          return isProRef.current;
        }

        const purchaseOrRestore =
          result === PAYWALL_RESULT.PURCHASED ||
          result === PAYWALL_RESULT.RESTORED;
        const mayHaveNewPurchase =
          purchaseOrRestore || result === PAYWALL_RESULT.NOT_PRESENTED;

        let info: CustomerInfo;
        if (mayHaveNewPurchase) {
          info = await syncCustomerInfoUntilEntitlementActive(
            entitlementId,
            checkEntitlement,
          );
        } else {
          try {
            await Purchases.invalidateCustomerInfoCache();
          } catch {
            /* ignore */
          }
          info = await Purchases.getCustomerInfo();
          checkEntitlement(info);
        }

        let unlocked = entitlementUnlocked(info, entitlementId);

        // StoreKit can confirm payment before CustomerInfo updates — unlock optimistically
        // so users aren't stuck behind the paywall after paying.
        if (!unlocked && purchaseOrRestore) {
          isProRef.current = true;
          setIsPro(true);
          void AsyncStorage.setItem(PRO_UNLOCKED_CACHE_KEY, "1").catch(() => {});
          unlocked = true;
          void syncCustomerInfoUntilEntitlementActive(
            entitlementId,
            checkEntitlement,
          ).catch(() => {});
        }

        if (unlocked) {
          await refresh();
        }
        return unlocked;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (__DEV__) console.error("[RevenueCat] showPaywall failed:", e);
        // User cancelled purchase — don't alarm them.
        if (/cancel|cancelled|canceled|purchase.?cancelled/i.test(msg)) {
          return isProRef.current;
        }
        const offeringsEmpty =
          /configuration|offerings.?empty|none of the products|error 23|couldn’t be fetched|could not be fetched/i.test(
            msg,
          );
        Alert.alert(
          offeringsEmpty ? "Paywall products unavailable" : "Purchase couldn’t finish",
          offeringsEmpty
            ? __DEV__
              ? "Simulator can’t load MS/YS unless StoreKit is active. In Xcode: open ios/FoodScan.xcworkspace → Product → Scheme → Edit Scheme → Run → Options → StoreKit Configuration = FoodScan.storekit → Product → Run (⌘R). Then try View paywall again."
              : "Subscription products aren’t available from the App Store yet. Try again later, or Restore Purchases if you already subscribed."
            : isLikelyNetworkError(msg)
              ? "Check your connection and try again. If you were charged, tap Restore Purchases in Settings."
              : "Something went wrong with the App Store. Try again, or Restore Purchases in Settings if you already subscribed.",
        );
        return false;
      }
    },
    [
      nativeAvailable,
      checkEntitlement,
      paywallOffering,
      packages.length,
      entitlementId,
      refresh,
      revenueCatDiagnostic.lastInitError,
      revenueCatDiagnostic.apiKeyConfigured,
      revenueCatDiagnostic.lastOfferingsError,
      reloadOfferingsOnly,
    ],
  );

  const restorePurchases = React.useCallback(async (): Promise<boolean> => {
    if (isDevFoodscanProBypass()) {
      isProRef.current = true;
      setIsPro(true);
      Alert.alert("Restored", "FoodScan Pro is active (dev unlock).");
      return true;
    }
    if (!nativeAvailable || Purchases == null) {
      Alert.alert(
        "Restore unavailable",
        revenueCatDiagnostic.lastInitError ||
          "In-app purchases aren’t available in this build.",
      );
      return false;
    }
    try {
      let info = await Purchases.restorePurchases();
      checkEntitlement(info);
      if (!entitlementUnlocked(info, entitlementId)) {
        info = await syncCustomerInfoUntilEntitlementActive(
          entitlementId,
          checkEntitlement,
        );
        checkEntitlement(info);
      }
      const unlocked = entitlementUnlocked(info, entitlementId) || isProRef.current;
      if (unlocked) {
        await refresh();
        Alert.alert("Restored", "Your FoodScan Pro access is active.");
        return true;
      }
      Alert.alert(
        "No purchases found",
        "We couldn’t find an active FoodScan Pro subscription for this Apple ID / Google account.",
      );
      return false;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (__DEV__) console.error("[RevenueCat] restore failed:", e);
      if (/cancel|cancelled|canceled/i.test(msg)) return false;
      Alert.alert(
        "Restore failed",
        isLikelyNetworkError(msg)
          ? "Check your connection and try again."
          : "Couldn’t restore purchases. Try again in a moment.",
      );
      return false;
    }
  }, [
    checkEntitlement,
    nativeAvailable,
    entitlementId,
    refresh,
    revenueCatDiagnostic.lastInitError,
  ]);

  const purchasePackage = React.useCallback(
    async (pkg: PurchasesPackage): Promise<boolean> => {
      if (!nativeAvailable || Purchases == null) return false;
      try {
        const { customerInfo } = await Purchases.purchasePackage(pkg);
        checkEntitlement(customerInfo);
        if (entitlementUnlocked(customerInfo, entitlementId)) return true;
        const synced = await syncCustomerInfoUntilEntitlementActive(
          entitlementId,
          checkEntitlement,
        );
        if (entitlementUnlocked(synced, entitlementId)) return true;
        // purchasePackage resolved ⇒ StoreKit accepted payment; unlock while RC catches up
        isProRef.current = true;
        setIsPro(true);
        void AsyncStorage.setItem(PRO_UNLOCKED_CACHE_KEY, "1").catch(() => {});
        void syncCustomerInfoUntilEntitlementActive(
          entitlementId,
          checkEntitlement,
        ).catch(() => {});
        return true;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (/cancel|cancelled|canceled|purchase.?cancelled/i.test(msg)) {
          return false;
        }
        if (__DEV__) console.error("[RevenueCat] purchasePackage failed:", e);
        Alert.alert(
          "Purchase failed",
          isLikelyNetworkError(msg)
            ? "Check your connection and try again."
            : "The App Store couldn’t complete the purchase. Try again, or Restore Purchases if you were charged.",
        );
        return false;
      }
    },
    [checkEntitlement, nativeAvailable, entitlementId],
  );

  const resetPurchasesForTesting = React.useCallback(async () => {
    if (!__DEV__) return;
    lastRegisteredProRef.current = null;
    try {
      await AsyncStorage.removeItem(PRO_UNLOCKED_CACHE_KEY);
    } catch {
      /* ignore */
    }
    // Force free tier for this session. Keep EXPO_PUBLIC_DEV_UNLOCK_PRO=0 or Pro returns on reload.
    isProRef.current = false;
    setIsPro(false);

    if (nativeAvailable && Purchases != null) {
      try {
        await Purchases.logOut();
      } catch (e) {
        if (__DEV__) {
          console.warn(
            "[RevenueCat] resetPurchasesForTesting logOut failed:",
            e,
          );
        }
      }
      try {
        await Purchases.invalidateCustomerInfoCache();
      } catch {
        /* ignore */
      }
      // Do not call getCustomerInfo() here: sandbox receipt can re-attach Pro immediately.
      void Purchases.setAttributes({ pro_subscriber: "false" }).catch(() => {});
      await reloadOfferingsOnly();
    }
    const { count } = await getDailyScanCount();
    setScansUsedToday(count);
  }, [nativeAvailable, reloadOfferingsOnly]);

  const value = React.useMemo(
    () => ({
      isPro,
      loading,
      scansUsedToday,
      freeScansRemaining,
      bonusChatsRemaining,
      consumeBonusChat,
      recordScan,
      canScan,
      canUseAssistant,
      showPaywall,
      restorePurchases,
      packages,
      purchasePackage,
      refresh,
      purchasesAvailable: nativeAvailable,
      revenueCatDiagnostic,
      paywallOffering,
      entitlementId,
      applyCustomerInfo,
      resetPurchasesForTesting,
    }),
    [
      isPro,
      loading,
      scansUsedToday,
      freeScansRemaining,
      bonusChatsRemaining,
      consumeBonusChat,
      recordScan,
      canScan,
      canUseAssistant,
      showPaywall,
      restorePurchases,
      packages,
      purchasePackage,
      refresh,
      nativeAvailable,
      revenueCatDiagnostic,
      paywallOffering,
      entitlementId,
      applyCustomerInfo,
      resetPurchasesForTesting,
    ],
  );

  return (
    <SubscriptionContext.Provider value={value}>
      {children}
    </SubscriptionContext.Provider>
  );
}

const DEFAULT_SUBSCRIPTION: SubscriptionContextValue = {
  isPro: false,
  loading: true,
  scansUsedToday: 0,
  freeScansRemaining: FREE_DAILY_SCANS,
  bonusChatsRemaining: 0,
  consumeBonusChat: async () => false,
  canScan: true,
  canUseAssistant: false,
  recordScan: async () => true,
  showPaywall: async () => false,
  restorePurchases: async () => false,
  packages: [],
  purchasePackage: async () => false,
  refresh: async () => {},
  purchasesAvailable: false,
  revenueCatDiagnostic: {
    apiKeyConfigured: false,
    nativeModuleDetected: false,
    lastInitError: null,
    lastOfferingsError: null,
  },
  paywallOffering: null,
  entitlementId: DEFAULT_ENTITLEMENT_ID,
  applyCustomerInfo: () => {},
  resetPurchasesForTesting: async () => {},
};

export function useSubscription(): SubscriptionContextValue {
  const ctx = React.useContext(SubscriptionContext);
  return ctx ?? DEFAULT_SUBSCRIPTION;
}

export { FREE_DAILY_SCANS };
