// iOS registers its native StoreKit adapter at launch. Prices come from the store.
import type { PlanId } from "./plan";

/** Entitlement id that unlocks Pro (must match App Store Connect / RevenueCat). */
export const PRO_ENTITLEMENT = "pro";

export type StoreProduct = {
  /** Store product / package id passed back to purchase(). */
  id: string;
  /** Which of our plans this is, if the adapter can tell (for ordering/labels). */
  planId?: PlanId;
  title: string;
  /** Localized price from the store, e.g. "₺299,99". Never built in code. */
  priceString: string;
  /** Localized renewal period from the store, e.g. "aylık". */
  periodLabel: string;
  /** Intro offer from the store, e.g. "3 gün ücretsiz", if the user is eligible. */
  introLabel?: string;
  savingLabel?: string;
};

export type PurchaseResult =
  | { status: "purchased"; entitlements: string[] }
  | { status: "cancelled" }
  /** Ask to Buy / SCA: Apple will finish it later; nothing is unlocked yet. */
  | { status: "pending" }
  | { status: "failed"; message: string };

export interface StoreAdapter {
  /** Shown in diagnostics only, e.g. "RevenueCat". */
  readonly name: string;
  getProducts(): Promise<StoreProduct[]>;
  purchase(productId: string): Promise<PurchaseResult>;
  /** Re-syncs with the Apple ID; returns the entitlement ids now active. */
  restore(): Promise<string[]>;
  /** Entitlement ids currently active for this user, as verified by the store. */
  activeEntitlements(): Promise<string[]>;
  /** Opens the store's own subscription management, if supported. */
  manageSubscriptions?(): Promise<void>;
}

let adapter: StoreAdapter | null = null;

/** Call once at startup when a real store SDK is configured. */
export function registerStoreAdapter(next: StoreAdapter) {
  adapter = next;
}

export function getStoreAdapter(): StoreAdapter | null {
  return adapter;
}
