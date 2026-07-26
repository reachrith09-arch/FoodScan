#!/usr/bin/env node
/**
 * Sync EXPO_PUBLIC_* secrets from Doppler into local `.env` (gitignored).
 * Usage: pnpm env:sync
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const result = spawnSync(
  "doppler",
  ["secrets", "download", "--no-file", "--format", "env"],
  { encoding: "utf8", cwd: root },
);

if (result.status !== 0) {
  console.error(result.stderr || result.stdout || "doppler failed");
  process.exit(result.status ?? 1);
}

const vals = {};
for (const line of (result.stdout || "").split("\n")) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
  const eq = trimmed.indexOf("=");
  const k = trimmed.slice(0, eq).trim();
  let v = trimmed.slice(eq + 1).trim();
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    v = v.slice(1, -1);
  }
  v = v.replace(/\\n/g, "\n").replace(/\\"/g, '"');
  vals[k] = v;
}

if (!vals.EXPO_PUBLIC_SUPABASE_ANON_KEY) {
  for (const alt of [
    "EXPO_PUBLIC_SUPABASE_ANON_KEY_",
    "EXPO_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY",
  ]) {
    if (vals[alt]) {
      vals.EXPO_PUBLIC_SUPABASE_ANON_KEY = vals[alt];
      break;
    }
  }
}

// Preserve local-only Pro unlock for simulator testing
vals.EXPO_PUBLIC_DEV_UNLOCK_PRO = vals.EXPO_PUBLIC_DEV_UNLOCK_PRO || "1";

const wanted = [
  "EXPO_PUBLIC_OPENAI_API_KEY",
  "EXPO_PUBLIC_SUPABASE_URL",
  "EXPO_PUBLIC_SUPABASE_ANON_KEY",
  "EXPO_PUBLIC_REVENUECAT_API_KEY",
  "EXPO_PUBLIC_REVENUECAT_OFFERING_ID",
  "EXPO_PUBLIC_REVENUECAT_ENTITLEMENT_ID",
  "EXPO_PUBLIC_OPENAI_VISION_MODEL",
  "EXPO_PUBLIC_OPENAI_VISION_FALLBACK",
  "EXPO_PUBLIC_DEV_UNLOCK_PRO",
];

const lines = [
  "# Generated from Doppler + local overrides. Do not commit.",
  "# Refresh: pnpm env:sync",
  "",
];
const present = [];
const missing = [];
for (const k of wanted) {
  const v = (vals[k] || "").trim();
  if (!v) {
    missing.push(k);
    continue;
  }
  lines.push(`${k}="${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`);
  present.push(k);
}

writeFileSync(resolve(root, ".env"), `${lines.join("\n")}\n`, "utf8");
console.log("Wrote .env with:", present.join(", ") || "(none)");
if (missing.length) {
  console.log("Optional missing:", missing.join(", "));
}
console.log("Restart Metro with: pnpm start:clear");
