// The signed-in Supabase account as React state: who it is and whether it is a
// real account. Personal use stays on the anonymous session from
// ensureSession(); social actions need a verified sign-in method, mirroring
// require_real_account() on the server (20261205_email_google_identities.sql):
// non-anonymous AND (Apple or Google identity, or a confirmed email identity).
import { create } from "zustand";
import type { Session, User } from "@supabase/supabase-js";
import { backendEnabled, supabase } from "@/src/services/supabase";

export type Method = "apple" | "google" | "email";

type Account = {
  /** False until the stored session has been read. */
  ready: boolean;
  userId: string | null;
  isAnonymous: boolean;
  /** Verified sign-in methods on this account (empty while anonymous). */
  methods: Method[];
  email: string | null;
  /** Email added to an anonymous account whose link hasn't been opened yet. */
  pendingEmail: string | null;
};

export const useAccount = create<Account>(() => ({
  ready: !backendEnabled,
  userId: null,
  isAnonymous: true,
  methods: [],
  email: null,
  pendingEmail: null,
}));

function methodsOf(user: User, isAnonymous: boolean): Method[] {
  if (isAnonymous) return [];
  const providers = new Set<string>([
    ...(user.identities ?? []).map((i) => i.provider),
    ...((user.app_metadata?.providers as string[] | undefined) ?? []),
  ]);
  const out: Method[] = [];
  if (providers.has("apple")) out.push("apple");
  if (providers.has("google")) out.push("google");
  // Same rule as the server: an email identity row plus a confirmed address.
  const emailIdentity = (user.identities ?? []).some((i) => i.provider === "email");
  if (emailIdentity && user.email_confirmed_at) out.push("email");
  return out;
}

function apply(session: Session | null) {
  const user = session?.user;
  // Only an explicit false counts as a real account.
  const isAnonymous = user ? user.is_anonymous !== false : true;
  useAccount.setState({
    ready: true,
    userId: user?.id ?? null,
    isAnonymous,
    methods: user ? methodsOf(user, isAnonymous) : [],
    email: user && !isAnonymous ? (user.email ?? null) : null,
    pendingEmail: user?.new_email ?? null,
  });
}

if (backendEnabled) {
  supabase.auth.getSession().then(
    ({ data }) => apply(data.session),
    () => useAccount.setState({ ready: true }),
  );
  supabase.auth.onAuthStateChange((_event, session) => apply(session));
}

/** A real account can create and redeem invites and change friendships. */
export const useIsRealAccount = () =>
  useAccount((a) => backendEnabled && !!a.userId && !a.isAnonymous && a.methods.length > 0);
