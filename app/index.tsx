import { useProfileOwner } from "@/src/social/appleAccount";
import { resumeSetup } from "@/src/onboarding/flow";
import { Redirect } from "expo-router";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";

import { useAccount, useIsRealAccount } from "@/src/social/account";
import { backendEnabled } from "@/src/services/supabase";

export default function IndexScreen() {
  const { isAuthenticated } = useSessionStore();
  const { onboardingSlidesCompleted, accountGateCompleted } = useFTUEStore();

  const real = useIsRealAccount();
  const ready = useAccount(s => s.ready);
  const owner = useProfileOwner(s => s.owner);
  const user = useAccount(s => s.userId);
  if (backendEnabled && !ready) return null;

  if (!onboardingSlidesCompleted) {
    return <Redirect href="/(onboarding)/welcome" />;
  }

  if (!accountGateCompleted || !isAuthenticated || (backendEnabled && !real)) {
    return <Redirect href="/auth" />;
  }

  if (backendEnabled && user !== owner) return <Redirect href="/auth" />;
  return <Redirect href={resumeSetup()} />;
}
