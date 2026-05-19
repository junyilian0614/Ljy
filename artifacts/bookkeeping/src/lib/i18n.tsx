import { useContext } from "react";
import { LanguageContext } from "./i18n-context";

export type { Lang, Translations } from "./i18n-context";
export { LanguageProvider } from "./i18n-provider";

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}

export function useT() {
  return useLanguage().t;
}
