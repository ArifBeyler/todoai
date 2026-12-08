// The widget's own credential: lets the home-screen widget fetch this
// account's newest gift on its WidgetKit timeline while the app is not
// running, without any Supabase session (no access or refresh token is ever
// shared with the widget).
// Server: supabase/migrations/20261221_widget_background.sql
//   register_widget_installation(p_installation, p_secret)  signed-in, real account
//   revoke_widget_installation(p_secret)                      anyone holding the secret
// Widget: targets/dayframe-widget/GiftFeed.swift (widget_feed, set_widget_push_token)
//
// Keychain item "widgetInstall" (shared group, this device only):
//   { v: 1, id, secret, owner, url, anonKey }
//   secret   32 random bytes, base64url; only its SHA-256 is stored server-side
//   owner    the real account it was registered for
//   url/anonKey  the public project address the widget calls (not secrets)
// "widgetGift" is the widget's last answer for that installation; it is
// deleted together with the installation.
//
// Rules: one installation per signed-in real account. Any account change
// (sign-out, switch, losing real status, another project) deletes the item
// and the widget's gift first, then revokes the old secret best-effort. A
// secret or id the server says belongs to someone else is never retried: a
// fresh pair is generated. Registration is idempotent and repeated on launch
// / foreground (throttled), so a row lost server-side comes back.
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { currentWidgetPushToken, reloadWidgetTimelines } from "@/modules/distortion-wave/widget";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { apnsEnvironment } from "@/src/notifications/apnsEnvironment";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount } from "@/src/social/account";

/** Shared keychain options; must match the widget's queries (service + ":no-auth"). */
export const widgetKeychain = {
  accessGroup: "73ANVUDATZ.com.arifbeyler.dayframe.frame",
  keychainService: "DayFrameWidget",
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
const INSTALL_KEY = "widgetInstall";
const GIFT_KEY = "widgetGift";
/** Re-register (idempotent) at most this often per process. */
const REFRESH_MS = 6 * 60 * 60 * 1000;

const URL_BASE = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const ANON_KEY = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();

type Install = { v: 1; id: string; secret: string; owner: string; url: string; anonKey: string };

const B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function base64url(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += B64URL[(n >> 18) & 63] + B64URL[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += B64URL[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += B64URL[n & 63];
  }
  return out;
}

const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseInstall(json: string | null): Install | null | "invalid" {
  if (!json) return null;
  try {
    const p = JSON.parse(json) as Partial<Install>;
    if (p.v === 1 && typeof p.id === "string" && UUID_RE.test(p.id)
        && typeof p.secret === "string" && SECRET_RE.test(p.secret)
        && typeof p.owner === "string" && p.owner
        && typeof p.url === "string" && typeof p.anonKey === "string") {
      return p as Install;
    }
  } catch {
    // fall through
  }
  return "invalid";
}

/** The account a widget installation may exist for: a signed-in real account. */
function realOwner(): string | null {
  const a = useAccount.getState();
  return backendEnabled && a.ready && a.userId && !a.isAnonymous && a.methods.length > 0 ? a.userId : null;
}

/** Best-effort server-side delete; holding the secret is the authority. */
function revoke(inst: Pick<Install, "secret" | "url" | "anonKey">) {
  if (!inst.url || !inst.anonKey) return;
  void fetch(`${inst.url}/rest/v1/rpc/revoke_widget_installation`, {
    method: "POST",
    headers: { apikey: inst.anonKey, Authorization: `Bearer ${inst.anonKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_secret: inst.secret }),
  }).catch(() => undefined);
}

let registered: { id: string; at: number } | null = null;

/** Removes the installation and its gift locally first, then revokes it. */
async function clear(inst: Install | null) {
  registered = null;
  await SecureStore.deleteItemAsync(GIFT_KEY, widgetKeychain);
  await SecureStore.deleteItemAsync(INSTALL_KEY, widgetKeychain);
  reloadWidgetTimelines();
  if (inst) revoke(inst);
}

async function syncOnce() {
  if (!useAccount.getState().ready) return;
  const owner = realOwner();
  const stored = parseInstall(await SecureStore.getItemAsync(INSTALL_KEY, widgetKeychain));
  let inst: Install | null = stored === "invalid" ? null : stored;
  if (stored === "invalid" || (inst && (inst.owner !== owner || inst.url !== URL_BASE || inst.anonKey !== ANON_KEY))) {
    await clear(inst);
    inst = null;
  }
  if (!owner || !URL_BASE || !ANON_KEY) return;

  for (let attempt = 0; attempt < 2; attempt++) {
    if (realOwner() !== owner) return; // changed meanwhile: the queued rerun handles it
    if (!inst) {
      inst = {
        v: 1,
        id: Crypto.randomUUID().toLowerCase(),
        secret: base64url(Crypto.getRandomBytes(32)),
        owner,
        url: URL_BASE,
        anonKey: ANON_KEY,
      };
      // Stored before registering, so the secret is never lost; until the
      // server knows it, the widget just gets "revoked" (no gift).
      await SecureStore.deleteItemAsync(GIFT_KEY, widgetKeychain);
      await SecureStore.setItemAsync(INSTALL_KEY, JSON.stringify(inst), widgetKeychain);
      registered = null;
    }
    const recentlyRegistered = registered?.id === inst.id && Date.now() - registered.at < REFRESH_MS;
    try {
      if (!recentlyRegistered) {
        await rpcAs<unknown>(owner, "register_widget_installation", { p_installation: inst.id, p_secret: inst.secret });
        registered = { id: inst.id, at: Date.now() };
        reloadWidgetTimelines();
      }
      const token = await currentWidgetPushToken();
      const environment = token ? await apnsEnvironment().catch(() => null) : null;
      if (token && environment && realOwner() === owner) {
        await rpcAs(owner, "set_widget_push_token", {
          p_secret: inst.secret, p_token: token, p_environment: environment,
        });
      }
      return;
    } catch (e) {
      const reason = e instanceof RpcError ? (e.reason ?? e.kind) : "";
      if (reason === "unavailable" || reason === "invalid_installation") {
        // Someone else's id/secret (or malformed): never reclaimed, rotate.
        await clear(inst);
        inst = null;
        continue;
      }
      if (reason === "not_real_account" || reason === "not_signed_in") {
        await clear(inst);
        return;
      }
      return; // offline / session hiccup / account switch: retried on the next trigger
    }
  }
}

let running = false;
let again = false;

/**
 * Brings the widget installation in line with the current account. Safe to
 * call often (account changes, launch, foreground); runs serially, and a call
 * during a run schedules one rerun with the latest account.
 */
export function syncWidgetInstallation(): void {
  if (!backendEnabled) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  void (async () => {
    try {
      do {
        again = false;
        await syncOnce();
      } while (again);
    } catch (error) {
      registered = null;
      console.warn("DayFrame widget kurulumu güncellenemedi", error);
    } finally {
      running = false;
    }
  })();
}
