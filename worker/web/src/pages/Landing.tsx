import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GHOST_ICON } from "../components/GhostIcon";

const PILLS = [
  "Questions",
  "Explanations",
  "Planning",
  "Writing",
  "Chat",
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

  return (
    <main className="flex flex-col min-h-[100dvh] bg-black text-white">
      <header className="flex shrink-0 items-center justify-between px-6 py-4">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold">
          <span className="block h-[26px] w-[26px] text-white">{GHOST_ICON}</span>
          GhostGPT
        </Link>
        <button
          onClick={() => navigate("/chat")}
          className="flex items-center gap-2 px-4 py-2 rounded-full border border-[#333] text-sm hover:bg-[#111] transition-colors"
        >
          Start chat
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center">
        <h1 className="mb-2 text-[clamp(32px,6vw,48px)] font-light tracking-tight">
          What can I help with?
        </h1>
        <p className="mb-8 max-w-[600px] text-gray-400 text-sm">
          A private place to ask questions, understand ideas and talk things through.
          No account, no saved history — it disappears when you refresh or start a new chat.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mb-8 max-w-[600px] w-full rounded-[24px] border border-[#222] bg-[#0a0a0a] p-1 shadow-lg"
        >
          <div className="flex items-center gap-3 px-4 py-3">
            <span className="text-gray-500">Ask GhostGPT</span>
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Teach me something new…"
              className="flex-1 bg-transparent border-0 outline-none text-white placeholder-gray-500 text-sm"
            />
            <button
              type="submit"
              className="rounded-full bg-white p-1 text-black transition-transform hover:scale-105"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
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

        <div className="flex flex-wrap justify-center gap-2">
          {PILLS.map((pill) => (
            <button
              key={pill}
              type="button"
              onClick={() => {
                setQuery(pill);
                navigate(`/chat?prompt=${encodeURIComponent(pill)}`);
              }}
              className="rounded-full border border-[#222] bg-[#0a0a0a] px-4 py-2 text-sm text-gray-300 hover:bg-[#111] transition-colors"
            >
              {pill}
            </button>
          ))}
        </div>
      </main>

      <footer className="shrink-0 px-6 py-4 text-center text-[10px] text-gray-500">
        Created by Abdulmalik Adebayo Omoniyi — AI Engineer and business growth strategist
        <span className="block mt-1">GhostGPT keeps no saved history. It is private, but not fully anonymous.</span>
      </footer>
    </main>
  );
}