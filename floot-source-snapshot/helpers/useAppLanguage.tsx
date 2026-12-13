import { useCallback, useEffect, useState } from "react";

export type AppLanguage = "ar" | "en";
export const APP_LANGUAGE_KEY = "souq-style-language";

function readInitialLanguage(): AppLanguage {
  if (typeof window === "undefined") return "ar";
  try {
    const requested = new URLSearchParams(window.location.search).get("souq_lang");
    if (requested === "ar" || requested === "en") {
      window.localStorage.setItem(APP_LANGUAGE_KEY, requested);
      return requested;
    }
    const saved = window.localStorage.getItem(APP_LANGUAGE_KEY);
    if (saved === "ar" || saved === "en") return saved;
    return window.navigator.language.toLowerCase().startsWith("en") ? "en" : "ar";
  } catch {
    return "ar";
  }
}

/** Shared, persistent locale preference for every Floot page and the Android WebView. */
export function useAppLanguage() {
  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage);

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(APP_LANGUAGE_KEY, next);
      window.dispatchEvent(new Event("souq-style-language-change"));
    } catch (error) {
      console.warn("Could not persist the language preference", error);
    }
  }, []);

  useEffect(() => {
    const sync = () => {
      try {
        const saved = window.localStorage.getItem(APP_LANGUAGE_KEY);
        if (saved === "ar" || saved === "en") setLanguageState(saved);
      } catch (error) {
        console.warn("Could not read the language preference", error);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === APP_LANGUAGE_KEY) sync();
    };
    window.addEventListener("storage", onStorage);
    window.addEventListener("souq-style-language-change", sync);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("souq-style-language-change", sync);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  return { language, setLanguage, en: language === "en", rtl: language === "ar" };
}