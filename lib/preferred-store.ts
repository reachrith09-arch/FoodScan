/**
 * Remember the shopper's usual grocery chain (from receipt scans)
 * so result swaps can prefer store / private brands.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  detectStoreChain,
  STORE_CHAINS,
  type StoreChain,
  type StoreChainId,
} from "@/lib/store-chains";

const KEY = "PREFERRED_STORE_CHAIN_ID";

export async function getPreferredStoreChain(): Promise<StoreChain | null> {
  try {
    const id = await AsyncStorage.getItem(KEY);
    if (!id) return null;
    return STORE_CHAINS.find((c) => c.id === id) ?? null;
  } catch {
    return null;
  }
}

export async function setPreferredStoreChainId(
  id: StoreChainId | null,
): Promise<void> {
  try {
    if (!id) {
      await AsyncStorage.removeItem(KEY);
      return;
    }
    await AsyncStorage.setItem(KEY, id);
  } catch {
    /* ignore */
  }
}

/** Persist chain when a receipt names a known store. */
export async function rememberStoreFromReceipt(
  storeName: string | null | undefined,
): Promise<StoreChain | null> {
  const chain = detectStoreChain(storeName);
  if (chain) await setPreferredStoreChainId(chain.id);
  return chain;
}
