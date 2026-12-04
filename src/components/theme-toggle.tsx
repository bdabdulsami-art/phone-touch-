import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyTheme, getTheme, setTheme, type ThemeMode } from "@/lib/theme";

/** زرار تبديل الوضع الليلي/الفاتح — أيقونة في الهيدر، أو زرار بنص في صفحة «حسابي». */
export function ThemeToggle({ showLabel }: { showLabel?: boolean }) {
  const [mode, setMode] = useState<ThemeMode>("light");
  useEffect(() => {
    const current = getTheme();
    setMode(current);
    applyTheme(current);
  }, []);
  const next: ThemeMode = mode === "dark" ? "light" : "dark";
  function toggle() {
    setTheme(next);
    setMode(next);
  }
  if (showLabel) {
    return (
      <button
        type="button"
        onClick={toggle}
        className="inline-flex h-11 items-center gap-2 rounded-md border border-line bg-bg-elev px-4 text-sm font-medium"
      >
        {mode === "dark" ? <Sun className="size-4" strokeWidth={1.75} /> : <Moon className="size-4" strokeWidth={1.75} />}
        {mode === "dark" ? "الوضع الفاتح" : "الوضع الليلي"}
      </button>
    );
  }
  return (
    <button
      type="button"
      aria-label={mode === "dark" ? "الوضع الفاتح" : "الوضع الليلي"}
      onClick={toggle}
      className="grid size-10 shrink-0 place-items-center rounded-md border border-line bg-bg-elev"
    >
      {mode === "dark" ? <Sun className="size-5" strokeWidth={1.75} /> : <Moon className="size-5" strokeWidth={1.75} />}
    </button>
  );
}
