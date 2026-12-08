import { useEffect, useState, type ReactNode } from "react";
import { I18nextProvider } from "react-i18next";
import i18n, { languageReady } from "@/src/i18n/config";

export function I18nProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let mounted = true;
    void languageReady.then(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, []);
  return <I18nextProvider i18n={i18n}>{ready ? children : null}</I18nextProvider>;
}
