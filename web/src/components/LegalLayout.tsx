import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { GHOST_ICON } from "./GhostIcon";

type LegalLayoutProps = {
  title: string;
  updated?: string;
  children: ReactNode;
};

export default function LegalLayout({ title, updated, children }: LegalLayoutProps) {
  return (
    <main className="min-h-[100dvh] bg-black text-white">
      <header className="mx-auto flex max-w-[720px] items-center justify-between px-6 py-5 sm:px-10">
        <Link to="/" className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
          <span className="block h-[26px] w-[26px] text-white">{GHOST_ICON}</span>
          GhostGPT
        </Link>
        <Link
          to="/"
          className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-[#cfcfcf] transition-colors hover:border-[#444] hover:text-white"
        >
          Back to GhostGPT
        </Link>
      </header>

      <article className="mx-auto max-w-[720px] px-6 pb-20 pt-6 sm:px-10">
        <h1 className="text-[clamp(28px,5vw,40px)] font-semibold leading-tight tracking-tight">
          {title}
        </h1>
        {updated && (
          <p className="mt-3 text-[13px] uppercase tracking-[0.14em] text-[#6a6a6a]">
            {updated}
          </p>
        )}

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-[#b0b0b0] [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2 [&_h2]:mt-8 [&_h2]:mb-2 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:text-white [&_li]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5">
          {children}
        </div>

        <div className="mt-14 border-t border-[#1a1a1a] pt-6 text-[13px] text-[#6a6a6a]">
          <Link to="/" className="hover:text-white">
            ← Back to GhostGPT
          </Link>
        </div>
      </article>
    </main>
  );
}