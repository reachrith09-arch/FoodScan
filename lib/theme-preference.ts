import { Appearance } from "react-native";
import { getSettings } from "@/lib/storage";

export type ColorSchemePreference = "light" | "dark" | "system";

/**
 * Apply the in-app appearance preference.
 * iOS pageSheet / formSheet Modals can briefly report the system scheme and
 * wipe Appearance.setColorScheme — callers should reassert after those present.
 */
export function applyColorSchemePreference(mode: ColorSchemePreference) {
  if (mode === "system") {
    // RN accepts null / unspecified depending on version
    Appearance.setColorScheme(null);
  } else {
    Appearance.setColorScheme(mode);
  }
}

export async function reassertStoredColorScheme(): Promise<ColorSchemePreference> {
  const s = await getSettings();
  applyColorSchemePreference(s.colorScheme);
  return s.colorScheme;
}

/**
 * While a native Modal is visible, keep forcing the stored light/dark preference
 * if Appearance flips to the system scheme (common with presentationStyle pageSheet).
 */
export function lockColorSchemeWhile(active: boolean): { dispose: () => void } {
  let disposed = false;
  let removeListener: (() => void) | undefined;
  let preference: ColorSchemePreference = "system";

  if (!active) {
    return {
      dispose: () => {
        disposed = true;
      },
    };
  }

  void getSettings().then((s) => {
    if (disposed) return;
    preference = s.colorScheme;
    applyColorSchemePreference(preference);
    if (preference === "system") return;
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      if (disposed) return;
      if (colorScheme !== preference) {
        applyColorSchemePreference(preference);
      }
    });
    removeListener = () => sub.remove();
  });

  return {
    dispose: () => {
      disposed = true;
      removeListener?.();
      void reassertStoredColorScheme();
    },
  };
}
