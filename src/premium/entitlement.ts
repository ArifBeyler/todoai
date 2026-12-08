// Verified Pro entitlement. `active` is true only when the store adapter says
// the "pro" entitlement is active; nothing in the app (a Buy tap, a trial
// button, a cached flag) can set it on its own. Without a store adapter the
// status is "unavailable" and Pro stays off.
//
// It is deliberately not persisted: the store SDK keeps its own signed cache
// (so Pro survives offline launches once an adapter is registered), and an old
// local flag could otherwise outlive a refund or expiry.
import { create } from "zustand";
import { useSessionStore } from "@state/useSessionStore";
import { getStoreAdapter, PRO_ENTITLEMENT, type PurchaseResult, type StoreProduct } from "./store";

export type StoreStatus =
  /** Not asked yet this launch. */
  | "idle"
  | "checking"
  /** No store SDK in this build: honest preview, no purchases. */
  | "unavailable"
  | "ready"
  | "error";

type EntitlementState = {
  status: StoreStatus;
  active: boolean;
  products: StoreProduct[];
  error: string | null;
  refresh: () => Promise<void>;
  purchase: (productId: string) => Promise<PurchaseResult>;
  /** Returns true when restore found an active Pro entitlement. */
  restore: () => Promise<boolean>;
};

/**
 * Keep the legacy session flag (read by FTUE hooks) in line with the verified
 * answer. Earlier builds set it from a mocked Buy button, so a stale `true`
 * must not survive once we know the real state.
 */
function syncSession(active: boolean) {
  const session = useSessionStore.getState();
  if (session.isPremium !== active) session.setPremium(active);
}

const hasPro = (ids: string[]) => ids.includes(PRO_ENTITLEMENT);

let inflight: Promise<void> | null = null;

export const useEntitlementStore = create<EntitlementState>()((set) => ({
  status: "idle",
  active: false,
  products: [],
  error: null,

  refresh: () => {
    if (inflight) return inflight;
    const adapter = getStoreAdapter();
    if (!adapter) {
      set({ status: "unavailable", active: false, products: [], error: null });
      syncSession(false);
      return Promise.resolve();
    }
    set({ status: "checking", error: null });
    inflight = (async () => {
      try {
        const [ids, products] = await Promise.all([
          adapter.activeEntitlements(),
          adapter.getProducts(),
        ]);
        const active = hasPro(ids);
        set({ status: "ready", active, products, error: null });
        syncSession(active);
      } catch (e) {
        // Keep the last verified `active`; a network blip must not lock a payer out.
        set({ status: "error", error: e instanceof Error ? e.message : "store_error" });
      } finally {
        inflight = null;
      }
    })();
    return inflight;
  },

  purchase: async (productId) => {
    const adapter = getStoreAdapter();
    if (!adapter) return { status: "failed", message: "store_unavailable" };
    const result = await adapter.purchase(productId);
    if (result.status === "purchased") {
      // Trust the store's entitlement list, not the fact that the sheet closed.
      const active = hasPro(result.entitlements);
      set({ active });
      syncSession(active);
    }
    return result;
  },

  restore: async () => {
    const adapter = getStoreAdapter();
    if (!adapter) return false;
    const active = hasPro(await adapter.restore());
    set({ active });
    syncSession(active);
    return active;
  },
}));

/** Whether this build can talk to a real store at all. */
export const storeConfigured = () => getStoreAdapter() !== null;
