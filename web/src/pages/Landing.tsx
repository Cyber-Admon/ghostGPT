
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GHOST_ICON } from "../components/GhostIcon";

const SUGGESTED_PROMPTS = [
  "I have something on my mind.",
  "Help me think through an idea.",
  "I need an outside perspective.",
];

export default function Landing() {
  const [query, setQuery] = useState("");
  const navigate = useNavigate();

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const q = query.trim();

    if (!q) return;

    navigate(`/chat?prompt=${encodeURIComponent(q)}`);
  };

  const openPrompt = (prompt: string) => {
    setQuery(prompt);
    navigate(`/chat?prompt=${encodeURIComponent(prompt)}`);
  };

  return (
    <main className="flex min-h-[100dvh] flex-col bg-black text-white">

      {/* Header */}
      <header className="flex shrink-0 items-center justify-between px-6 py-5 sm:px-10">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight"
        >
          <span className="block h-[26px] w-[26px] text-white">
            {GHOST_ICON}
          </span>
          GhostGPT
        </Link>

        <button
          onClick={() => navigate("/chat")}
          className="rounded-full border border-[#2a2a2a] px-4 py-2 text-sm text-[#cfcfcf] transition-colors hover:border-[#444] hover:text-white"
        >
          Start chat
        </button>
      </header>

      {/* Hero */}
      <section className="mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center px-6 py-10 text-center sm:px-10">

        {/* Headline */}
        <h1 className="max-w-[680px] text-balance text-[clamp(30px,5.4vw,46px)] font-semibold leading-[1.15] tracking-tight">
          A{" "}
          <span className="text-[#e5484d]">
            Private Space
          </span>{" "}
          for things you can&apos;t say out loud.
        </h1>

        {/* Description */}
        <p className="mt-4 max-w-[560px] text-[15px] leading-relaxed text-[#9a9a9a]">
          Your thoughts, secrets, questions, and ideas.
          Whatever is on your mind, bring it here.
        </p>

        {/* Chat input */}
        <form
          onSubmit={handleSubmit}
          className="mt-8 w-full max-w-[600px] rounded-2xl border border-[#262626] bg-[#0c0c0c] p-1.5 transition-colors focus-within:border-[#3a3a3a]"
        >
          <div className="flex items-center gap-3 px-3.5 py-2.5">
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What's on your mind?"
              aria-label="What's on your mind?"
              className="min-w-0 flex-1 bg-transparent text-left text-[15px] text-white outline-none placeholder:text-[#6a6a6a]"
            />

            <button
              type="submit"
              aria-label="Send"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black transition-transform hover:scale-105"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <line x1="22" y1="2" x2="11" y2="13" />
                <polygon points="22 2 15 22 11 13 2 9 22 2" />
              </svg>
            </button>
          </div>
        </form>

        {/* Suggested prompts */}
        <div className="mt-4 flex w-full max-w-[600px] flex-wrap items-center justify-center gap-2">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => openPrompt(prompt)}
              className="rounded-full border border-[#222] bg-[#0c0c0c] px-4 py-2 text-[13px] text-[#b8b8b8] transition-colors hover:border-[#3a3a3a] hover:text-white"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Privacy reassurance */}
        <p className="mt-6 text-center text-[12px] leading-relaxed text-[#6a6a6a]">
          No account. No saved history. No memory between conversations.
        </p>
      </section>

      {/* Footer */}
      <footer className="shrink-0 border-t border-[#1a1a1a] px-6 py-5 sm:px-10">
        <div className="mx-auto flex max-w-[1100px] flex-col items-center gap-3 text-center text-[12px] text-[#6a6a6a] sm:flex-row sm:justify-between">

          <a
            href="https://thebrandadmon.xyz"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#b8b8b8] underline-offset-2 transition-colors hover:text-white hover:underline"
          >
            Abdulmalik Adebayo Omoniyi
          </a>

          <nav
            aria-label="Legal"
            className="flex items-center justify-center gap-4"
          >
            <Link
              to="/privacy"
              className="transition-colors hover:text-white"
            >
              Privacy Policy
            </Link>

            <Link
              to="/terms"
              className="transition-colors hover:text-white"
            >
              Terms of Use
            </Link>
          </nav>

          <span>
            © {new Date().getFullYear()} GhostGPT. All rights reserved.
          </span>
        </div>
      </footer>
    </main>
  );
}
