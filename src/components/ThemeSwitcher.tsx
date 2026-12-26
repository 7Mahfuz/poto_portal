"use client";

import { useSyncExternalStore } from "react";
import { Moon, Newspaper, Sun } from "lucide-react";
import { parseTheme, THEME_COOKIE, THEMES, type Theme } from "@/lib/theme";

const ICONS = { potomac: Newspaper, claude: Sun, dark: Moon };
const EVENT = "p24-theme";

function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  return () => window.removeEventListener(EVENT, cb);
}

/** `initial` is the theme from the cookie, so the server and first client render agree. */
export function ThemeSwitcher({ initial, onPanel = false, className = "" }: { initial: Theme; onPanel?: boolean; className?: string }) {
  const theme = useSyncExternalStore(subscribe, () => parseTheme(document.documentElement.dataset.theme), () => initial);

  function choose(next: Theme) {
    document.documentElement.dataset.theme = next;
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    window.dispatchEvent(new Event(EVENT));
  }

  return (
    <div role="group" aria-label="Colour theme" className={`shrink-0 gap-0.5 rounded-lg border p-0.5 ${onPanel ? "border-white/12" : "border-line bg-paper"} ${className}`}>
      {THEMES.map(({ id, label, tip }) => {
        const Icon = ICONS[id];
        const active = theme === id;
        const colours = onPanel
          ? active ? "bg-white/12 text-white" : "text-white/60 hover:text-white"
          : active ? "bg-surface text-navy ring-1 ring-line" : "text-muted hover:text-ink";
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            aria-label={`${label} theme`}
            data-tip={tip}
            onClick={() => choose(id)}
            className={`flex size-7 items-center justify-center rounded-md transition-colors focus-visible:outline-2 focus-visible:outline-current ${colours}`}
          >
            <Icon className="size-4" aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
