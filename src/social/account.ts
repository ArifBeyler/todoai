// The signed-in Supabase account as React state: who it is and whether it is a
// real (Apple-linked) account. Personal use stays on the anonymous session
// from ensureSession(); social actions need `isAnonymous === false`.
import { create } from "zustand";
import type { Session } from "@supabase/supabase-js";
import { backendEnabled, supabase } from "@/src/services/supabase";

type Account = {
  /** False until the stored session has been read. */
  ready: boolean;
  userId: string | null;
  isAnonymous: boolean;
};

export const useAccount = create<Account>(() => ({
  ready: !backendEnabled,
  userId: null,
  isAnonymous: true,
}));

function apply(session: Session | null) {
  const user = session?.user;
  useAccount.setState({
    ready: true,
    userId: user?.id ?? null,
    // Only an explicit false counts as a real account.
    isAnonymous: user ? user.is_anonymous !== false : true,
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
  useAccount((a) => backendEnabled && !!a.userId && !a.isAnonymous);
