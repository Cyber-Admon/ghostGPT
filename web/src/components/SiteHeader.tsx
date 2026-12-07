import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { GHOST_ICON } from "./GhostIcon";

export default function SiteHeader({ children }: { children: ReactNode }) {
  return (
    <header className="flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
      <Link
        to="/"
        className="interaction-focus flex items-center gap-2.5 rounded-sm text-lg font-bold tracking-tight"
      >
        <span className="block h-[26px] w-[26px] text-white">
          {GHOST_ICON}
        </span>
        GhostGPT
      </Link>
      {children}
    </header>
  );
}
