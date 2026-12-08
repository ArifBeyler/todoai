import { uiText } from "@/src/i18n/uiCopy";
import { requireOptionalNativeModule } from "expo-modules-core";
import { Platform } from "react-native";
import { registerStoreAdapter, type StoreProduct } from "./store";
import { useSessionStore } from "@state/useSessionStore";

import { useEntitlementStore } from "./entitlement";

type NativeStore = {
  products(): Promise<StoreProduct[]>;
  activeEntitlements(): Promise<string[]>;
  purchase(id: string): Promise<{ status: string }>;
  restore(): Promise<string[]>;
  manage(): Promise<void>;
  addListener(event: "accessChanged", cb: (value: { entitlements: string[] }) => void): { remove(): void };
};

const store = Platform.OS === "ios" ? requireOptionalNativeModule<NativeStore>("CrushdotStore") : null;

if (store) {
  const apply = (entitlements: string[]) => {
    const active = entitlements.includes("pro");
    useEntitlementStore.setState({ active });
    useSessionStore.getState().setPremium(active);
  };
  store.addListener("accessChanged", event => apply(event.entitlements));
  registerStoreAdapter({
    name: "StoreKit",
    getProducts: () => store.products(),
    activeEntitlements: () => store.activeEntitlements(),
    restore: () => store.restore(),
    manageSubscriptions: () => store.manage(),
    purchase: async id => {
      const result = await store.purchase(id);
      if (result.status === "purchased") return { status: "purchased", entitlements: await store.activeEntitlements() };
      if (result.status === "cancelled" || result.status === "pending") return { status: result.status };
      return { status: "failed", message: uiText("Satın alma doğrulanamadı.") };
    },
  });
}
