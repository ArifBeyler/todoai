import { useEffect, useState } from "react";
export function useSecondsLeft(deadline: number, enabled: boolean) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!enabled || !deadline) return;
    let timeout: ReturnType<typeof setTimeout>;
    function schedule() {
      const ms = deadline - Date.now();
      if (ms <= 0) return;
      timeout = setTimeout(
        () => {
          tick((n) => n + 1);
          schedule();
        },
        ((ms - 1) % 1000) + 1,
      );
    }
    schedule();
    return () => clearTimeout(timeout);
  }, [deadline, enabled]);
  return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
}
