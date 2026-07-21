import { Platform } from "react-native";
import { parsePortionToGrams } from "@/lib/meal-score";
import { getDisplayProductName } from "@/lib/product-display";
import { getSettings, setSettings } from "@/lib/storage";
import type { ScanResult } from "@/types/food";

export const APP_GROUP = "group.com.foodscan.app";

export type HealthHub = "apple_health" | "health_connect" | "none";

export interface HealthSyncStatus {
  hub: HealthHub;
  available: boolean;
  writeEnabled: boolean;
  readStepsEnabled: boolean;
  /** True when native module is linked (dev client rebuild required). */
  nativeReady: boolean;
  message: string;
}

function estimateKcal(scan: ScanResult): number {
  const kcal100 =
    Number(
      scan.product.nutriments?.["energy-kcal_100g"] ??
        scan.product.nutriments?.energy ??
        0,
    ) || 0;
  const portionG =
    parsePortionToGrams(scan.product.serving_size ?? "") ??
    (scan.mealIngredients?.some((l) => l.portion)
      ? scan.mealIngredients
          .map((l) => parsePortionToGrams(l.portion ?? "") ?? 0)
          .reduce((a, b) => a + b, 0) || null
      : null);
  const scale = portionG != null && portionG > 0 ? portionG / 100 : 1;
  return Math.max(0, kcal100 * scale);
}

function nutrientPerServing(scan: ScanResult, per100: number): number {
  const portionG =
    parsePortionToGrams(scan.product.serving_size ?? "") ??
    (scan.mealIngredients?.some((l) => l.portion)
      ? scan.mealIngredients
          .map((l) => parsePortionToGrams(l.portion ?? "") ?? 0)
          .reduce((a, b) => a + b, 0) || null
      : null);
  const scale = portionG != null && portionG > 0 ? portionG / 100 : 1;
  return Math.max(0, per100 * scale);
}

function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

async function loadHealthKit(): Promise<
  typeof import("@kingstinct/react-native-healthkit") | null
> {
  if (Platform.OS !== "ios") return null;
  try {
    return await import("@kingstinct/react-native-healthkit");
  } catch {
    return null;
  }
}

async function loadHealthConnect(): Promise<
  typeof import("react-native-health-connect") | null
> {
  if (Platform.OS !== "android") return null;
  try {
    return await import("react-native-health-connect");
  } catch {
    return null;
  }
}

export async function getHealthSyncStatus(): Promise<HealthSyncStatus> {
  const settings = await getSettings();
  const writeEnabled = !!settings.healthWriteEnabled;
  const readStepsEnabled = !!settings.healthReadStepsEnabled;

  if (Platform.OS === "ios") {
    const HK = await loadHealthKit();
    if (!HK) {
      return {
        hub: "apple_health",
        available: false,
        writeEnabled,
        readStepsEnabled,
        nativeReady: false,
        message:
          "Rebuild the iOS app (dev client) to enable Apple Health / Apple Watch sync.",
      };
    }
    try {
      const available = await HK.isHealthDataAvailable();
      return {
        hub: "apple_health",
        available,
        writeEnabled,
        readStepsEnabled,
        nativeReady: true,
        message: available
          ? "Apple Watch and Fitbit data sync through Apple Health when linked in the Health app."
          : "Apple Health is not available on this device.",
      };
    } catch {
      return {
        hub: "apple_health",
        available: false,
        writeEnabled,
        readStepsEnabled,
        nativeReady: false,
        message: "Apple Health module needs a native rebuild.",
      };
    }
  }

  if (Platform.OS === "android") {
    const HC = await loadHealthConnect();
    if (!HC) {
      return {
        hub: "health_connect",
        available: false,
        writeEnabled,
        readStepsEnabled,
        nativeReady: false,
        message:
          "Rebuild the Android app to enable Health Connect (Fitbit, Wear OS, etc.).",
      };
    }
    try {
      const status = await HC.getSdkStatus();
      const available = status === HC.SdkAvailabilityStatus.SDK_AVAILABLE;
      return {
        hub: "health_connect",
        available,
        writeEnabled,
        readStepsEnabled,
        nativeReady: true,
        message: available
          ? "Fitbit, Wear OS, and other apps sync through Health Connect when linked."
          : "Install or update Health Connect to sync wearables.",
      };
    } catch {
      return {
        hub: "health_connect",
        available: false,
        writeEnabled,
        readStepsEnabled,
        nativeReady: false,
        message: "Health Connect needs a native rebuild.",
      };
    }
  }

  return {
    hub: "none",
    available: false,
    writeEnabled: false,
    readStepsEnabled: false,
    nativeReady: false,
    message: "Wearable sync is available on iOS and Android builds.",
  };
}

export async function enableHealthSync(opts: {
  write?: boolean;
  readSteps?: boolean;
}): Promise<{ ok: boolean; message: string }> {
  const write = opts.write ?? true;
  const readSteps = opts.readSteps ?? true;

  if (Platform.OS === "ios") {
    const HK = await loadHealthKit();
    if (!HK) {
      return {
        ok: false,
        message: "Rebuild the iOS app to enable Apple Health.",
      };
    }
    const available = await HK.isHealthDataAvailable();
    if (!available) {
      return { ok: false, message: "Apple Health is not available." };
    }
    const toShare: string[] = [];
    const toRead: string[] = [];
    if (write) {
      toShare.push(
        "HKQuantityTypeIdentifierDietaryEnergyConsumed",
        "HKQuantityTypeIdentifierDietarySugar",
        "HKQuantityTypeIdentifierDietarySodium",
        "HKQuantityTypeIdentifierDietaryProtein",
        "HKQuantityTypeIdentifierDietaryCarbohydrates",
        "HKQuantityTypeIdentifierDietaryFatTotal",
      );
    }
    if (readSteps) {
      toRead.push("HKQuantityTypeIdentifierStepCount");
    }
    await HK.requestAuthorization({
      toShare: toShare as never,
      toRead: toRead as never,
    });
    await setSettings({
      healthWriteEnabled: write,
      healthReadStepsEnabled: readSteps,
    });
    return {
      ok: true,
      message:
        "Connected to Apple Health. Apple Watch and Fitbit appear here when linked in Health.",
    };
  }

  if (Platform.OS === "android") {
    const HC = await loadHealthConnect();
    if (!HC) {
      return {
        ok: false,
        message: "Rebuild the Android app to enable Health Connect.",
      };
    }
    const initialized = await HC.initialize();
    if (!initialized) {
      return { ok: false, message: "Could not initialize Health Connect." };
    }
    const permissions: { accessType: "read" | "write"; recordType: string }[] =
      [];
    if (write) {
      permissions.push({ accessType: "write", recordType: "Nutrition" });
    }
    if (readSteps) {
      permissions.push({ accessType: "read", recordType: "Steps" });
    }
    await HC.requestPermission(permissions as never);
    await setSettings({
      healthWriteEnabled: write,
      healthReadStepsEnabled: readSteps,
    });
    return {
      ok: true,
      message:
        "Connected to Health Connect. Link Fitbit or Wear OS in Health Connect settings.",
    };
  }

  return { ok: false, message: "Unsupported platform." };
}

export async function disableHealthSync(): Promise<void> {
  await setSettings({
    healthWriteEnabled: false,
    healthReadStepsEnabled: false,
  });
}

/** Write a scanned meal/product into Apple Health or Health Connect. */
export async function syncScanToHealth(scan: ScanResult): Promise<void> {
  const settings = await getSettings();
  if (!settings.healthWriteEnabled) return;

  const kcal = estimateKcal(scan);
  if (kcal <= 0) return;

  const name = getDisplayProductName(scan.product);
  const when = new Date(scan.timestamp);
  const end = when;
  const start = new Date(when.getTime() - 15 * 60 * 1000);

  const sugar = nutrientPerServing(
    scan,
    Number(scan.product.nutriments?.sugars_100g ?? 0) || 0,
  );
  const sodiumMg = nutrientPerServing(
    scan,
    Number(scan.product.nutriments?.sodium_100g ?? 0) || 0,
  );
  const protein = nutrientPerServing(
    scan,
    Number(scan.product.nutriments?.proteins_100g ?? 0) || 0,
  );
  const carbs = nutrientPerServing(
    scan,
    Number(scan.product.nutriments?.carbohydrates_100g ?? 0) || 0,
  );
  const fat = nutrientPerServing(
    scan,
    Number(scan.product.nutriments?.fat_100g ?? 0) || 0,
  );

  if (Platform.OS === "ios") {
    const HK = await loadHealthKit();
    if (!HK) return;
    try {
      await HK.saveQuantitySample(
        "HKQuantityTypeIdentifierDietaryEnergyConsumed",
        "kcal",
        kcal,
        start,
        end,
        { HKFoodType: name } as never,
      );
      if (sugar > 0) {
        await HK.saveQuantitySample(
          "HKQuantityTypeIdentifierDietarySugar",
          "g",
          sugar,
          start,
          end,
        );
      }
      if (sodiumMg > 0) {
        await HK.saveQuantitySample(
          "HKQuantityTypeIdentifierDietarySodium",
          "mg",
          sodiumMg,
          start,
          end,
        );
      }
      if (protein > 0) {
        await HK.saveQuantitySample(
          "HKQuantityTypeIdentifierDietaryProtein",
          "g",
          protein,
          start,
          end,
        );
      }
      if (carbs > 0) {
        await HK.saveQuantitySample(
          "HKQuantityTypeIdentifierDietaryCarbohydrates",
          "g",
          carbs,
          start,
          end,
        );
      }
      if (fat > 0) {
        await HK.saveQuantitySample(
          "HKQuantityTypeIdentifierDietaryFatTotal",
          "g",
          fat,
          start,
          end,
        );
      }
    } catch {
      // Permission denied or native error — ignore for scan flow.
    }
    return;
  }

  if (Platform.OS === "android") {
    const HC = await loadHealthConnect();
    if (!HC) return;
    try {
      await HC.initialize();
      await HC.insertRecords([
        {
          recordType: "Nutrition",
          startTime: start.toISOString(),
          endTime: end.toISOString(),
          name,
          energy: { value: kcal, unit: "kilocalories" },
          ...(sugar > 0
            ? {
                totalCarbohydrate: { value: carbs || sugar, unit: "grams" },
                sugar: { value: sugar, unit: "grams" },
              }
            : {}),
          ...(sodiumMg > 0
            ? { sodium: { value: sodiumMg / 1000, unit: "grams" } }
            : {}),
          ...(protein > 0
            ? { protein: { value: protein, unit: "grams" } }
            : {}),
          ...(fat > 0 ? { totalFat: { value: fat, unit: "grams" } } : {}),
        },
      ] as never);
    } catch {
      // ignore
    }
  }
}

/** Today's step count from Apple Health / Health Connect (0 if unavailable). */
export async function getTodaySteps(): Promise<number | null> {
  const settings = await getSettings();
  if (!settings.healthReadStepsEnabled) return null;

  const from = startOfToday();
  const to = new Date();

  if (Platform.OS === "ios") {
    const HK = await loadHealthKit();
    if (!HK) return null;
    try {
      const stats = await HK.queryStatisticsForQuantity(
        "HKQuantityTypeIdentifierStepCount",
        ["cumulativeSum"],
        {
          from,
          to,
          unit: "count",
        } as never,
      );
      const sum =
        (stats as { sumQuantity?: { quantity?: number } })?.sumQuantity
          ?.quantity ??
        (stats as { sum?: number })?.sum ??
        null;
      return typeof sum === "number" && Number.isFinite(sum)
        ? Math.round(sum)
        : 0;
    } catch {
      return null;
    }
  }

  if (Platform.OS === "android") {
    const HC = await loadHealthConnect();
    if (!HC) return null;
    try {
      await HC.initialize();
      const result = await HC.aggregateRecord({
        recordType: "Steps",
        timeRangeFilter: {
          operator: "between",
          startTime: from.toISOString(),
          endTime: to.toISOString(),
        },
      } as never);
      const count =
        (result as { COUNT_TOTAL?: number })?.COUNT_TOTAL ??
        (result as { count?: number })?.count ??
        null;
      return typeof count === "number" && Number.isFinite(count)
        ? Math.round(count)
        : 0;
    } catch {
      return null;
    }
  }

  return null;
}

export async function openHealthHubSettings(): Promise<void> {
  if (Platform.OS === "ios") {
    const { Linking } = await import("react-native");
    const urls = ["x-apple-health://", "App-prefs:HEALTH"];
    for (const url of urls) {
      try {
        const can = await Linking.canOpenURL(url);
        if (can) {
          await Linking.openURL(url);
          return;
        }
      } catch {
        // try next
      }
    }
    await Linking.openSettings();
    return;
  }
  if (Platform.OS === "android") {
    const HC = await loadHealthConnect();
    if (
      HC &&
      typeof (HC as { openHealthConnectSettings?: () => void })
        .openHealthConnectSettings === "function"
    ) {
      (
        HC as { openHealthConnectSettings: () => void }
      ).openHealthConnectSettings();
      return;
    }
    const { Linking } = await import("react-native");
    try {
      await Linking.openURL(
        "https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata",
      );
    } catch {
      await Linking.openSettings();
    }
  }
}
