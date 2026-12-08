// Kept for older imports. It used to mock purchases (Buy set isPremium = true);
// it now only exposes the store-verified entitlement from src/premium. Nothing
// here can grant Pro: purchases go through the registered StoreAdapter.
import { useEntitlementStore } from "@/src/premium/entitlement";

export const useRevenueCat = () => {
  const isPremium = useEntitlementStore((s) => s.active);
  const status = useEntitlementStore((s) => s.status);
  const products = useEntitlementStore((s) => s.products);
  const refresh = useEntitlementStore((s) => s.refresh);
  const purchase = useEntitlementStore((s) => s.purchase);
  const restore = useEntitlementStore((s) => s.restore);

  return {
    isPremium,
    status,
    products,
    refresh,
    /** Buys a store product; Pro unlocks only if the store returns the entitlement. */
    purchase,
    restorePurchases: async () => ({ success: await restore() }),
  };
};
