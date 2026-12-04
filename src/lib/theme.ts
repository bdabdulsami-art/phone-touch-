/** الوضع الليلي — بيتحفظ في localStorage، والافتراضي الفاتح (الأزرق والأبيض). */

export type ThemeMode = "light" | "dark";

const KEY = "pt-theme";

export function getTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    return window.localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function applyTheme(mode: ThemeMode) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("dark", mode === "dark");
}

export function setTheme(mode: ThemeMode) {
  try {
    window.localStorage.setItem(KEY, mode);
  } catch {
    /* التخزين مش متاح — الوضع بيتطبق للجلسة دي بس */
  }
  applyTheme(mode);
}
