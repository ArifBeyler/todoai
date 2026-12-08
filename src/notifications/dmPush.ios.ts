import * as Application from "expo-application";
import * as Crypto from "expo-crypto";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import i18n from "@/src/i18n/config";
import { RpcError, rpcAs } from "@/src/discovery/nearby";
import { useAccount } from "@/src/social/account";

const STORE = "crushdot.dm-push.install.v1";
const storage = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
type Install = { id: string; generation: number; boundOwner?: string | null };
let allocation = Promise.resolve();
let suspended: string | null = null;
const listeners = new Set<() => void>();
export const nudgePush = () => listeners.forEach((fn) => fn());
export function onPushNudge(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

// Allocate in intent order before asking iOS for permissions or the token.
// The server ignores delayed writes with an older generation, including from
// a previous signed-in account or an earlier token rotation.
function nextInstall(create: boolean, awaitPreferenceFor?: string): Promise<Install | null> {
  const job = allocation.then(async () => {
    const raw = await SecureStore.getItemAsync(STORE, storage);
    if (!raw && !create) return null;
    const old = raw ? JSON.parse(raw) as Install : null;
    if (awaitPreferenceFor && old?.boundOwner === awaitPreferenceFor) return null;
    const next = { ...old, id: old?.id ?? Crypto.randomUUID(), generation: (old?.generation ?? 0) + 1 };
    await SecureStore.setItemAsync(STORE, JSON.stringify(next), storage);
    return next;
  });
  allocation = job.then(() => undefined, () => undefined);
  return job;
}
function noteBinding(install: Install, boundOwner: string | null) {
  const job = allocation.then(async () => {
    const raw = await SecureStore.getItemAsync(STORE, storage);
    const latest = raw ? JSON.parse(raw) as Install : null;
    if (latest?.generation === install.generation)
      await SecureStore.setItemAsync(STORE, JSON.stringify({ ...latest, boundOwner }), storage);
  });
  allocation = job.then(() => undefined, () => undefined);
  return job;
}
const active = (owner: string) => useAccount.getState().userId === owner;
const revoke = async (owner: string, install: Install) => {
  await rpcAs(owner, "unregister_dm_push", { installation_id: install.id, generation: install.generation });
  await noteBinding(install, null);
};
export async function releasePush(owner: string | null) {
  if (!owner) return;
  suspended = owner;
  const install = await nextInstall(false);
  if (install && active(owner)) await revoke(owner, install);
}
export function resumePush() { suspended = null; nudgePush(); }

export async function syncNativePush(owner: string, enabled: boolean | null, changedToken?: string, crushEnabled = false, socialEnabled = false) {
  if (!Device.isDevice || !active(owner) || suspended === owner) return;
  // While this account’s server preference loads, leave its existing binding
  // and queued deliveries intact. Revoke a different owner immediately.
  const install = await nextInstall(enabled === true, enabled === null ? owner : undefined);
  if (!install || !active(owner) || suspended === owner) return;
  if (!enabled) { await revoke(owner, install); return; }
  const perm = await Notifications.getPermissionsAsync();
  const granted = perm.granted || perm.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!granted) { if (active(owner)) await revoke(owner, install); return; }
  let env = await Application.getIosPushNotificationServiceEnvironmentAsync();
  // Store builds may omit embedded.mobileprovision. APNs issues production
  // tokens for App Store distributions; a real native token is still required.
  if (!env && await Application.getIosApplicationReleaseTypeAsync() === Application.ApplicationReleaseType.APP_STORE)
    env = "production";
  const topic = Application.applicationId;
  if (!topic || (env !== "development" && env !== "production")) throw new Error("missing_apns_environment");
  const token = changedToken ?? (await Notifications.getDevicePushTokenAsync()).data;
  if (typeof token !== "string" || !/^[a-f0-9]+$/i.test(token)) throw new Error("invalid_apns_token");
  if (!active(owner) || suspended === owner) return;
  await rpcAs(owner, "register_dm_push", {
    installation_id: install.id, generation: install.generation, token,
    topic, environment: env === "development" ? "sandbox" : "production",
  });
  await rpcAs(owner, "register_crush_device", {
    installation_id: install.id, generation: install.generation,
    zone: crushEnabled ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC" : null,
  });
  try {
    // This build can open request, accepted and event pushes.
    await rpcAs(owner, "register_social_device", {
      installation_id: install.id, generation: install.generation, enabled: socialEnabled,
    });
  } catch (err) {
    if (!(err instanceof RpcError && err.reason?.includes("Could not find the function public.register_social_device"))) throw err;
  }
  try {
    await rpcAs(owner, "set_push_language", {
      installation_id: install.id, generation: install.generation, language_code: i18n.language,
    });
  } catch (err) {
    // During a rolling deployment older servers can still register this device.
    if (!(err instanceof RpcError && err.reason?.includes("Could not find the function public.set_push_language"))) throw err;
  }
  await noteBinding(install, owner);
}
