/**
 * SDK 54+: `readAsStringAsync` on the root `expo-file-system` package throws — use legacy.
 * Image picker often omits `asset.base64` when `allowsEditing` is true; this reads the file URI.
 */
import * as FileSystem from "expo-file-system/legacy";

export interface NormalizedJpegImage {
  uri: string;
  base64: string;
}

export async function readImageUriAsBase64(
  uri: string,
): Promise<string | null> {
  if (!uri) return null;
  try {
    const b64 = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    return b64 && b64.length > 80 ? b64 : null;
  } catch {
    return null;
  }
}

function stripDataUrl(value: string): string {
  const trimmed = value.trim();
  const match = trimmed.match(/^data:image\/[^;]+;base64,([\s\S]+)$/i);
  return (match ? match[1] : trimmed).replace(/\s/g, "");
}

function mimeForImageBase64(base64: string): string {
  if (base64.startsWith("/9j")) return "image/jpeg";
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  if (base64.startsWith("UklGR")) return "image/webp";

  try {
    const header = atob(base64.slice(0, 48));
    if (header.includes("ftyp")) return "image/heic";
  } catch {
    // The manipulator will provide the definitive decode result.
  }
  return "image/jpeg";
}

async function manipulateToJpeg(
  source: string,
): Promise<NormalizedJpegImage | null> {
  try {
    // Load lazily so older development builds that do not contain the native
    // module can still start and scan picker-provided JPEG/PNG images.
    const { manipulateAsync, SaveFormat } = await import(
      "expo-image-manipulator"
    );
    const result = await manipulateAsync(source, [], {
      base64: true,
      compress: 0.85,
      format: SaveFormat.JPEG,
    });
    const base64 = result.base64?.replace(/\s/g, "") ?? "";
    if (!result.uri || base64.length < 80) return null;
    return { uri: result.uri, base64 };
  } catch {
    return null;
  }
}

/**
 * Decode picker/camera output with the platform image decoder and always emit JPEG.
 * The base64 fallback handles temporary picker URIs that become unreadable.
 */
export async function normalizeImageToJpegBase64(
  uri: string,
  pickerBase64?: string | null,
): Promise<NormalizedJpegImage | null> {
  const clean = pickerBase64 ? stripDataUrl(pickerBase64) : "";
  if (clean.length >= 80) {
    const mime = mimeForImageBase64(clean);
    // Vision providers already support these formats. Avoid requiring a newly
    // linked native module merely to re-encode an otherwise usable image.
    if (mime !== "image/heic") return { uri, base64: clean };

    const converted = await manipulateToJpeg(`data:${mime};base64,${clean}`);
    if (converted) return converted;
  }

  if (!uri) return null;
  const fileBase64 = await readImageUriAsBase64(uri);
  if (fileBase64) {
    const mime = mimeForImageBase64(fileBase64);
    if (mime !== "image/heic") return { uri, base64: fileBase64 };
  }

  return manipulateToJpeg(uri);
}
