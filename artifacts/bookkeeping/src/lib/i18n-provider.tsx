import { useState, useCallback } from "react";
import { translations, LanguageContext } from "./i18n-context";
import type { Lang, Translations } from "./i18n-context";

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem("lang");
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  return "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(getInitialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {}
  }, []);

  return (
    <LanguageContext.Provider
      value={{ lang, setLang, t: translations[lang] as unknown as Translations }}
    >
      {children}
    </LanguageContext.Provider>
  );
}
