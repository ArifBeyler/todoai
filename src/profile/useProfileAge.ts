import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { backendEnabled } from "@/src/services/supabase";
import { useProfileOwner } from "@/src/social/appleAccount";
import { useAccount } from "@/src/social/account";
import { ageOnDate } from "./birthDate";

export function useProfileAge() {
  const birthDate = useSessionStore(s => s.birthDate);
  const user = useAccount(a => a.userId);
  const owner = useProfileOwner(o => o.owner);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    // Reevaluate at midnight and when returning from a suspended app.
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const tick = () => setNow(new Date());
    const timer = setTimeout(tick, Math.max(0, midnight - Date.now()));
    const sub = AppState.addEventListener("change", state => { if (state === "active") tick(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [now]);
  const pending = backendEnabled && (!user || user !== owner);
  return { pending, age: pending ? null : ageOnDate(birthDate, now) };
}
