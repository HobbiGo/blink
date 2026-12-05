"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export const BLIN9_LANGUAGES = [
  { code: "id", label: "Bahasa Indonesia", native: "Indonesia", flag: "🇮🇩" },
  { code: "en", label: "English", native: "English", flag: "🇬🇧" },
  { code: "zh-CN", label: "Chinese (Simplified)", native: "简体中文", flag: "🇨🇳" },
  { code: "ja", label: "Japanese", native: "日本語", flag: "🇯🇵" },
  { code: "ko", label: "Korean", native: "한국어", flag: "🇰🇷" },
  { code: "es", label: "Spanish", native: "Español", flag: "🇪🇸" },
  { code: "fr", label: "French", native: "Français", flag: "🇫🇷" },
  { code: "ar", label: "Arabic", native: "العربية", flag: "🇸🇦" },
  { code: "fil", label: "Filipino", native: "Filipino", flag: "🇵🇭" },
  { code: "vi", label: "Vietnamese", native: "Tiếng Việt", flag: "🇻🇳" },
  { code: "km", label: "Khmer", native: "ភាសាខ្មែរ", flag: "🇰🇭" },
] as const;

export type Blin9Language = (typeof BLIN9_LANGUAGES)[number]["code"];
type LanguageContextValue = {
  language: Blin9Language;
  setLanguage: (language: Blin9Language) => void;
  languages: typeof BLIN9_LANGUAGES;
};
const LanguageContext = createContext<LanguageContextValue | null>(null);
const STORAGE_KEY = "blin9-language";
const COOKIE_KEY = "blin9_language";

function isLanguage(value: string): value is Blin9Language {
  return BLIN9_LANGUAGES.some((language) => language.code === value);
}

export function GlobalLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Blin9Language>("en");

  useEffect(() => {
    let active = true;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      const cookie = document.cookie.split("; ").find((item) => item.startsWith(COOKIE_KEY + "="))?.split("=")[1];
      const preferred = saved || (cookie ? decodeURIComponent(cookie) : "");
      if (preferred && isLanguage(preferred)) setLanguageState(preferred);
    } catch {
      // Browser storage is optional; English remains the fallback.
    }

    fetch("/api/preferences/language", { credentials: "same-origin", cache: "no-store" })
      .then(async (response) => response.ok ? response.json() : null)
      .then((data) => {
        if (active && typeof data?.language === "string" && isLanguage(data.language)) {
          setLanguageState(data.language);
          try {
            window.localStorage.setItem(STORAGE_KEY, data.language);
            document.cookie = COOKIE_KEY + "=" + encodeURIComponent(data.language) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
          } catch { /* Keep the account preference in memory. */ }
        }
      })
      .catch(() => undefined);

    return () => { active = false; };
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  const setLanguage = useCallback((next: Blin9Language) => {
    setLanguageState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.cookie = COOKIE_KEY + "=" + encodeURIComponent(next) + "; Path=/; Max-Age=31536000; SameSite=Lax; Secure";
    } catch { /* The current session still updates. */ }

    fetch("/api/preferences/language", {
      method: "PATCH",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ language: next }),
    }).catch(() => undefined);
  }, []);

  const value = useMemo(() => ({ language, setLanguage, languages: BLIN9_LANGUAGES }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useGlobalLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useGlobalLanguage must be used inside GlobalLanguageProvider");
  return context;
}

export function GlobalLanguageSwitcher() {
  const { language, setLanguage, languages } = useGlobalLanguage();
  return (
    <label className="blin9-language-control" aria-label="Website language">
      <span aria-hidden="true">文</span>
      <select value={language} onChange={(event) => setLanguage(event.target.value as Blin9Language)} aria-label="Choose website language">
        {languages.map((item) => <option key={item.code} value={item.code}>{item.flag} {item.native}</option>)}
      </select>
    </label>
  );
}
