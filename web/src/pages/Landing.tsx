
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Footer from "../components/Footer";
import SendButton from "../components/SendButton";
import SiteHeader from "../components/SiteHeader";

const HEADLINE =
  "A Private Space for things you can't say out loud.";

const TYPING_SPEED = 45;

const SUGGESTED_PROMPTS = [
  "I have something on my mind.",
  "Help me think through an idea.",
  "There's something I can't tell anyone.",
  "I need an outside perspective.",
];

export default function Landing() {
  const [query, setQuery] = useState("");
  const [typedText, setTypedText] = useState("");
  const [reducedMotion, setReducedMotion] = useState(false);

  const navigate = useNavigate();

  // Typewriter animation
  useEffect(() => {
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    let timer: number | undefined;

    const startAnimation = () => {
      window.clearInterval(timer);
      setReducedMotion(motionPreference.matches);

      if (motionPreference.matches) {
        setTypedText(HEADLINE);
        return;
      }

      let index = 0;
      setTypedText("");

      timer = window.setInterval(() => {
        index += 1;

        setTypedText(HEADLINE.slice(0, index));

        if (index >= HEADLINE.length) {
          window.clearInterval(timer);
        }
      }, TYPING_SPEED);
    };

    startAnimation();

    motionPreference.addEventListener("change", startAnimation);

    return () => {
      window.clearInterval(timer);

      motionPreference.removeEventListener(
        "change",
        startAnimation
      );
    };
  }, []);

  // Submit user message
  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const q = query.trim();

    if (!q) return;

    navigate(`/chat?prompt=${encodeURIComponent(q)}`);
  };

  // Open a suggested conversation
  const openPrompt = (prompt: string) => {
    setQuery(prompt);

    navigate(`/chat?prompt=${encodeURIComponent(prompt)}`);
  };

  return (
    <main className="app-scroll flex h-[100dvh] flex-col overflow-y-auto bg-black text-white">
      <SiteHeader>
        <button
          type="button"
          onClick={() => navigate("/chat")}
          className="header-action interaction-focus"
        >
          Start chat
        </button>
      </SiteHeader>

      {/* Main hero */}
      <section className="mx-auto flex w-full max-w-[680px] flex-1 flex-col justify-center px-6 py-10 text-left sm:px-10">

        {/* Animated headline */}
        <h1
          aria-label={HEADLINE}
          className="relative text-[clamp(30px,5.4vw,46px)] font-semibold leading-[1.1] tracking-tight text-white"
        >
          {/* Invisible headline reserves the final height */}
          <span
            aria-hidden="true"
            className="invisible block"
          >
            {HEADLINE}

            <span className="inline-block w-[3px]" />
          </span>

          {/* Visible animated headline */}
          <span
            aria-hidden="true"
            className="absolute inset-0 block"
          >
            {typedText}

            {/* Red blinking cursor */}
            {!reducedMotion && (
              <span
                className="ml-[3px] inline-block h-[0.9em] w-[3px] animate-pulse bg-accent align-[-0.04em]"
              />
            )}
          </span>
        </h1>

        {/* Chat input */}
        <form
          onSubmit={handleSubmit}
          className="composer mt-8 w-full"
        >
          <div className="flex items-center gap-3 px-3.5 py-2.5">
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="What's on your mind?"
              aria-label="What's on your mind?"
              className="composer-field"
            />

            <SendButton />
          </div>
        </form>

        {/* Suggested prompts */}
        <div className="mt-4 flex flex-wrap gap-2">
          {SUGGESTED_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => openPrompt(prompt)}
              className="prompt-chip interaction-focus"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Privacy reassurance */}
        <p className="mt-6 text-[13px] leading-relaxed text-muted">
          No account. No saved history. No memory between conversations.
        </p>
      </section>

      <Footer />
    </main>
  );
}
