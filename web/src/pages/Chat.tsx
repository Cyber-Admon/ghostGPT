
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { GHOST_ICON } from "../components/GhostIcon";
import {
  type ChatMessage,
  SESSION_MESSAGE_LIMIT,
  errorMessage,
  markdownToHtml,
} from "../lib/chat";

const API_URL = "/ghostgpt/api/chat";

const SUGGESTIONS = [
  {
    label: "How does inflation work?",
    prompt: "Explain how inflation works in simple terms",
  },
  {
    label: "Help me make a decision",
    prompt: "Help me think through a big decision I'm facing",
  },
  {
    label: "Calmer mornings",
    prompt: "What are some good habits for a calmer morning routine?",
  },
];

const TYPING_HTML = `
  <span class="inline-flex items-center gap-2 text-[#888] text-sm" aria-label="GhostGPT is thinking">
    <span class="relative flex h-3 w-3">
      <span class="absolute inline-flex h-full w-full rounded-full bg-[#888] opacity-75 motion-safe:animate-[ping_1.5s_cubic-bezier(0,0,0.2,1)_infinite]"></span>
      <span class="relative inline-flex h-3 w-3 rounded-full bg-[#666]"></span>
    </span>
    <span class="motion-safe:animate-[pulse_2s_cubic-bezier(0.4,0,0.6,1)_infinite]">Thinking</span>
    <span class="flex gap-0.5">
      <span class="h-1 w-1 rounded-full bg-[#666] motion-safe:animate-[bounce_1.4s_infinite]"></span>
      <span class="h-1 w-1 rounded-full bg-[#666] motion-safe:animate-[bounce_1.4s_0.2s_infinite]"></span>
      <span class="h-1 w-1 rounded-full bg-[#666] motion-safe:animate-[bounce_1.4s_0.4s_infinite]"></span>
    </span>
  </span>`;

const PROSE_CLASSES =
  "[&_p]:mb-3 [&_p:last-child]:mb-0 [&_ul]:mb-3 [&_ul]:ml-[22px] [&_ol]:mb-3 [&_ol]:ml-[22px] [&_li]:mb-1 [&_h4]:mt-3.5 [&_h4]:mb-1.5 [&_h4]:text-[15px] [&_pre]:mb-3 [&_pre]:overflow-x-auto [&_pre]:rounded-[10px] [&_pre]:border [&_pre]:border-[#333] [&_pre]:bg-[#1b1b1b] [&_pre]:px-3.5 [&_pre]:py-3 [&_code]:rounded-[5px] [&_code]:bg-[#252525] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_pre_code]:bg-none [&_pre_code]:p-0";

const CURSOR_CLASSES =
  "after:content-[''] after:inline-block after:w-0.5 after:h-4 after:bg-[#888] after:ml-0.5 after:align-middle after:motion-safe:animate-[blink_1s_step-end_infinite]";

function scrollToBottom(
  container: HTMLDivElement | null,
  force = false,
) {
  if (!container) return;

  const distance =
    container.scrollHeight -
    container.scrollTop -
    container.clientHeight;

  if (force || distance < 140) {
    container.scrollTop = container.scrollHeight;
  }
}

function sessionLimitReached(messages: ChatMessage[]) {
  return messages.length >= SESSION_MESSAGE_LIMIT;
}

export default function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [limitReached, setLimitReached] = useState(false);
  const [streamed, setStreamed] = useState("");
  const [error, setError] = useState("");
  const [initialPromptSent, setInitialPromptSent] = useState(false);

  const [searchParams] = useSearchParams();

  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const messagesRef = useRef<ChatMessage[]>([]);
  const loadingRef = useRef(false);
  const chatIdRef = useRef(0);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    loadingRef.current = isLoading;
  }, [isLoading]);

  // Automatically send prompts from the landing page.
  useEffect(() => {
    const prompt = searchParams.get("prompt");

    if (
      prompt &&
      !initialPromptSent &&
      !loadingRef.current
    ) {
      setInitialPromptSent(true);
      sendMessage(prompt);
    }
  }, [searchParams, initialPromptSent]);

  // Mobile viewport handling.
  useEffect(() => {
    if (!window.visualViewport) return;

    const syncHeight = () => {
      document.documentElement.style.setProperty(
        "--app-height",
        `${window.visualViewport!.height}px`,
      );

      window.scrollTo(0, 0);
    };

    window.visualViewport.addEventListener(
      "resize",
      syncHeight,
    );

    syncHeight();

    return () => {
      window.visualViewport?.removeEventListener(
        "resize",
        syncHeight,
      );
    };
  }, []);

  // Automatically resize the textarea.
  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [input]);

  // Keep the chat scrolled to the latest content.
  useEffect(() => {
    scrollToBottom(containerRef.current, true);
  }, [messages, limitReached, isLoading]);

  useEffect(() => {
    scrollToBottom(containerRef.current);
  }, [streamed]);

  function newChat() {
    chatIdRef.current += 1;

    setMessages([]);
    messagesRef.current = [];

    setInput("");
    setIsLoading(false);
    loadingRef.current = false;

    setLimitReached(false);
    setStreamed("");
    setError("");

    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  async function sendMessage(prompt: string) {
    const userMessage = prompt.trim();

    if (!userMessage || loadingRef.current) return;

    if (sessionLimitReached(messagesRef.current)) {
      setLimitReached(true);
      return;
    }

    const chatId = chatIdRef.current;

    loadingRef.current = true;

    setIsLoading(true);
    setError("");
    setStreamed("");
    setInput("");

    const next: ChatMessage[] = [
      ...messagesRef.current,
      {
        role: "user",
        content: userMessage,
      },
    ];

    messagesRef.current = next;
    setMessages(next);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
        },
        body: JSON.stringify({
          messages: next,
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));

        throw new Error(
          errorMessage(
            response.status,
            response.headers.get("Retry-After"),
            data.detail,
          ),
        );
      }

      if (!response.body) {
        throw new Error("Your browser does not support response streaming.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      let buffer = "";
      let full = "";

      function processEvent(event: string) {
        const dataLines = event
          .split(/\r?\n/)
          .filter((line) => line.startsWith("data:"))
          .map((line) => line.slice(5).trimStart());

        if (!dataLines.length) return;

        const raw = dataLines.join("\n");

        if (!raw.trim()) return;

        const payload = JSON.parse(raw);

        if (payload.error) {
          throw new Error(payload.error);
        }

        if (typeof payload.text === "string") {
          full += payload.text;

          // Render each incoming chunk immediately.
          setStreamed(full);
        }
      }

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (chatId !== chatIdRef.current) {
            await reader.cancel();
            return;
          }

          if (done) break;

          buffer += decoder.decode(value, {
            stream: true,
          });

          // Handle both LF and CRLF SSE separators.
          buffer = buffer.replace(/\r\n/g, "\n");

          const events = buffer.split("\n\n");

          // Keep the incomplete event for the next read.
          buffer = events.pop() ?? "";

          for (const event of events) {
            processEvent(event);
          }
        }

        // Flush any remaining decoder bytes.
        buffer += decoder.decode();

        // Process the final event if it has no trailing separator.
        if (buffer.trim()) {
          processEvent(buffer);
        }

      } finally {
        reader.releaseLock();
      }

      if (chatId !== chatIdRef.current) return;

      if (!full) {
        throw new Error("The AI returned an empty response.");
      }

      const withReply: ChatMessage[] = [
        ...next,
        {
          role: "assistant",
          content: full,
        },
      ];

      messagesRef.current = withReply;

      setMessages(withReply);
      setStreamed("");

      if (sessionLimitReached(withReply)) {
        setLimitReached(true);
      }

    } catch (caught) {
      if (chatId !== chatIdRef.current) return;

      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong.",
      );

      messagesRef.current = next;
      setMessages(next);
      setStreamed("");

    } finally {
      if (chatId === chatIdRef.current) {
        loadingRef.current = false;
        setIsLoading(false);

        requestAnimationFrame(() => {
          textareaRef.current?.focus();
        });
      }
    }
  }

  return (
    <main
      className="mx-auto flex max-w-[900px] flex-col px-4 py-6 sm:px-6"
      style={{ height: "var(--app-height, 100dvh)" }}
    >
      <header className="flex shrink-0 items-center justify-between">
        <Link
          to="/"
          className="flex items-center gap-2.5 text-xl font-bold text-white"
        >
          <span className="block h-[30px] w-[30px] text-white">
            {GHOST_ICON}
          </span>

          GhostGPT
        </Link>

        <button
          type="button"
          onClick={newChat}
          className="rounded-full border border-[#333] bg-[#222] px-4 py-2.5 text-sm text-white transition-colors hover:border-[#444] hover:bg-[#2b2b2b]"
        >
          + New chat
        </button>
      </header>

      <div
        ref={containerRef}
        className="flex min-h-0 flex-1 flex-col overflow-y-auto py-7 pr-1"
        style={{
          overscrollBehavior: "contain",
          scrollbarWidth: "thin",
        }}
      >
        {messages.length === 0 && !isLoading && (
          <div className="m-auto text-center motion-safe:animate-[rise_0.5s_ease-out_both]">
            <div className="mb-5 text-5xl text-[#777] motion-safe:animate-[float_5s_ease-in-out_infinite]">
              ◉
            </div>

            <h1 className="mb-3 text-[clamp(28px,5vw,42px)]">
              Ask anything.
            </h1>

            <p className="text-[#888]">
              A quiet space for your thoughts and questions.
            </p>

            <div className="mt-7 flex flex-wrap justify-center gap-2.5">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.label}
                  type="button"
                  onClick={() => sendMessage(suggestion.prompt)}
                  className="rounded-full border border-[#2e2e2e] bg-[#1b1b1b] px-4 py-2.5 text-[13px] text-[#cfcfcf] transition-colors hover:border-[#444] hover:bg-[#242424]"
                >
                  {suggestion.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-[22px]">
          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={`flex max-w-[85%] flex-col text-sm leading-[1.7] motion-safe:animate-[rise_0.25s_ease-out_both] ${
                message.role === "user"
                  ? "self-end rounded-[18px_18px_4px_18px] bg-[#252525] px-[18px] py-3.5"
                  : "self-start text-[#e5e5e5]"
              }`}
            >
              <div className="mb-1.5 flex items-center gap-2 text-[11px] text-[#777]">
                <span>
                  {message.role === "user" ? "You" : "GhostGPT"}
                </span>
              </div>

              <div
                className={PROSE_CLASSES}
                dangerouslySetInnerHTML={{
                  __html: markdownToHtml(message.content),
                }}
              />
            </div>
          ))}

          {/* Live streaming response */}
          {isLoading && (
            <div className="flex max-w-[85%] flex-col self-start text-sm leading-[1.7] text-[#e5e5e5] motion-safe:animate-[rise_0.25s_ease-out_both]">
              <div className="mb-1.5 flex items-center gap-2 text-[11px] text-[#777]">
                <span>GhostGPT</span>
              </div>

              {streamed ? (
                <div
                  className={`${PROSE_CLASSES} ${CURSOR_CLASSES}`}
                  dangerouslySetInnerHTML={{
                    __html: markdownToHtml(streamed),
                  }}
                />
              ) : (
                <div
                  dangerouslySetInnerHTML={{
                    __html: TYPING_HTML,
                  }}
                />
              )}
            </div>
          )}

          {error && (
            <div className="self-start text-sm text-[#e59a9a]">
              Sorry, I couldn&apos;t respond. {error}
            </div>
          )}

          {limitReached && (
            <div className="mx-auto mt-2 max-w-[440px] rounded-[18px] border border-[#333] bg-[#1b1b1b] px-7 py-5 text-center motion-safe:animate-[rise_0.25s_ease-out_both]">
              <p className="mb-3.5 text-sm text-[#e5e5e5]">
                You have reached your session limit.
              </p>

              <button
                type="button"
                onClick={newChat}
                className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-black transition-transform hover:-translate-y-px"
              >
                Start a new chat
              </button>
            </div>
          )}
        </div>
      </div>

      <form
        className="flex shrink-0 items-end gap-3 rounded-[18px] border border-[#333] bg-[#1b1b1b] p-3 transition-colors focus-within:border-[#5a5a5a]"
        onSubmit={(event) => {
          event.preventDefault();
          sendMessage(input);
        }}
      >
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              sendMessage(input);
            }
          }}
          placeholder="Ask GhostGPT anything..."
          rows={1}
          maxLength={10000}
          disabled={limitReached}
          className="max-h-40 flex-1 resize-none border-none bg-transparent p-2.5 text-[15px] text-white outline-none placeholder:text-[#777] disabled:opacity-50"
        />

        <button
          type="submit"
          disabled={isLoading || limitReached}
          className="h-10 w-10 shrink-0 rounded-full bg-white text-[22px] text-black transition-transform hover:not-disabled:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
        >
          ↑
        </button>
      </form>

      <footer className="shrink-0 pt-[18px] text-center text-[11px] text-[#666]">
        GhostGPT doesn&apos;t save your chat history.

        <span className="ml-1.5 max-sm:mt-0.5 max-sm:block">
          Ghost can make mistakes.
        </span>
      </footer>
    </main>
  );
}
