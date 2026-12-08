
import { Fragment, type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import Footer from "../components/Footer";
import SendButton from "../components/SendButton";
import SiteHeader from "../components/SiteHeader";
import {
  type ChatMessage,
  type ChatSource,
  SESSION_REQUEST_LIMIT,
  errorMessage,
  markdownToHtml,
} from "../lib/chat";

const API_URL = "/ghostgpt/api/chat";
const LONG_PRESS_MS = 450;
const LONG_PRESS_MOVE_PX = 10;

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
  <span class="inline-flex items-center gap-2 text-secondary text-sm" role="status" aria-label="GhostGPT is thinking">
    <span class="relative flex h-3 w-3">
      <span class="absolute inline-flex h-full w-full rounded-full bg-muted opacity-75 motion-safe:animate-[ping_1.5s_cubic-bezier(0,0,0.2,1)_infinite]"></span>
      <span class="relative inline-flex h-3 w-3 rounded-full bg-muted"></span>
    </span>
    <span class="motion-safe:animate-[pulse_2s_cubic-bezier(0.4,0,0.6,1)_infinite]">Thinking</span>
    <span class="flex gap-0.5">
      <span class="h-1 w-1 rounded-full bg-muted motion-safe:animate-[bounce_1.4s_infinite]"></span>
      <span class="h-1 w-1 rounded-full bg-muted motion-safe:animate-[bounce_1.4s_0.2s_infinite]"></span>
      <span class="h-1 w-1 rounded-full bg-muted motion-safe:animate-[bounce_1.4s_0.4s_infinite]"></span>
    </span>
  </span>`;

const PROSE_CLASSES =
  "wrap-anywhere [&_p]:mb-3 [&_p:last-child]:mb-0 [&_ul]:mb-3 [&_ul]:ml-5 [&_ul]:list-disc [&_ol]:mb-3 [&_ol]:ml-5 [&_ol]:list-decimal [&_li]:mb-1 [&_h4]:mt-3.5 [&_h4]:mb-1.5 [&_h4]:font-semibold [&_pre]:mb-3 [&_pre]:overflow-x-auto [&_pre]:rounded-xl [&_pre]:border [&_pre]:border-surface-border [&_pre]:bg-surface [&_pre]:px-3.5 [&_pre]:py-3 [&_code]:rounded [&_code]:bg-divider [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[13px] [&_pre_code]:bg-transparent [&_pre_code]:p-0";

const CURSOR_CLASSES =
  "after:content-[''] after:inline-block after:w-0.5 after:h-4 after:bg-accent after:ml-0.5 after:align-middle after:motion-safe:animate-[blink_1s_step-end_infinite]";

const MESSAGE_CLASSES =
  "flex flex-col text-[15px] leading-relaxed motion-safe:animate-[rise_0.25s_ease-out_both]";

const ASSISTANT_MESSAGE_CLASSES = "max-w-full self-start text-control-text";
const ACTION_ICONS = {
  retry: "M20 7v5h-5m5 0a8 8 0 1 0-2 5.3",
  copy: "M8 8h11a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1ZM16 4H5a1 1 0 0 0-1 1v11",
  edit: "m3 21 1.4-5.6L16.7 3.1a2 2 0 0 1 2.8 0l1.4 1.4a2 2 0 0 1 0 2.8L8.6 19.6 3 21Zm12-16 4 4",
};

function MessageAction({
  icon, label, onClick, disabled,
}: {
  icon: keyof typeof ACTION_ICONS;
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="interaction-focus grid size-9 place-items-center rounded-md text-secondary hover:bg-surface hover:text-white disabled:opacity-50"
    >
      <svg aria-hidden="true" className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d={ACTION_ICONS[icon]} />
      </svg>
    </button>
  );
}

function StreamingReply({ text, isSearching }: { text: string; isSearching: boolean }) {
  if (text) {
    return (
      <div
        className={`${PROSE_CLASSES} ${CURSOR_CLASSES}`}
        dangerouslySetInnerHTML={{ __html: markdownToHtml(text) }}
      />
    );
  }
  return isSearching ? null : <div dangerouslySetInnerHTML={{ __html: TYPING_HTML }} />;
}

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
  return messages.filter(({ role }) => role === "user").length >= SESSION_REQUEST_LIMIT;
}

export default function Chat({ takeInitialPrompt }: { takeInitialPrompt: () => string }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [streamed, setStreamed] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState("");
  const [replyIndex, setReplyIndex] = useState<number | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ index: number; label: string } | null>(null);
  const [editing, setEditing] = useState<{ index: number; text: string } | null>(null);
  const [revealedPrompt, setRevealedPrompt] = useState<ChatMessage | null>(null);
  const limitReached = sessionLimitReached(messages);
  const hasReply = replyIndex !== null && messages[replyIndex]?.role === "assistant";
  const hasLaterMessages = replyIndex !== null && (hasReply ? replyIndex + 1 : replyIndex) < messages.length;

  const containerRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const messagesRef = useRef<ChatMessage[]>([]);
  const loadingRef = useRef(false);
  const chatIdRef = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const promptPressRef = useRef<{
    message: ChatMessage;
    pointerId: number;
    x: number;
    y: number;
    timer: number;
  } | null>(null);

  useEffect(() => () => window.clearTimeout(promptPressRef.current?.timer), []);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    loadingRef.current = isLoading;
  }, [isLoading]);

  // Consume the landing prompt once, including when React repeats this effect.
  useEffect(() => {
    const prompt = takeInitialPrompt();
    if (prompt) sendMessage(prompt);
  }, [takeInitialPrompt]);

  // Mobile viewport handling.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    const syncHeight = () => {
      const container = containerRef.current;
      const atBottom = container &&
        container.scrollHeight - container.scrollTop - container.clientHeight < 4;

      document.documentElement.style.setProperty(
        "--app-height",
        `${viewport.height}px`,
      );

      if (atBottom) scrollToBottom(container, true);
      window.scrollTo(0, 0);
    };

    viewport.addEventListener("resize", syncHeight);
    window.addEventListener("resize", syncHeight);
    syncHeight();

    return () => {
      viewport.removeEventListener("resize", syncHeight);
      window.removeEventListener("resize", syncHeight);
      document.documentElement.style.removeProperty("--app-height");
    };
  }, []);

  // Automatically resize the textarea.
  useEffect(() => {
    const textarea = textareaRef.current;

    if (!textarea) return;

    textarea.style.height = "auto";
    textarea.style.height = `${textarea.scrollHeight}px`;
  }, [input]);

  useEffect(() => {
    if (!hasLaterMessages && editing === null) scrollToBottom(containerRef.current);
  }, [messages.length, limitReached, streamed, hasLaterMessages, editing]);

  function clearPromptPress() {
    window.clearTimeout(promptPressRef.current?.timer);
    promptPressRef.current = null;
  }

  function startPromptPress(event: ReactPointerEvent<HTMLDivElement>, message: ChatMessage) {
    if (event.pointerType !== "touch" && event.pointerType !== "pen") return;
    clearPromptPress();
    if (!event.isPrimary || event.button !== 0) return;

    promptPressRef.current = {
      message,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      timer: window.setTimeout(() => {
        promptPressRef.current = null;
        setRevealedPrompt(message);
      }, LONG_PRESS_MS),
    };
  }

  function movePromptPress(event: ReactPointerEvent<HTMLDivElement>) {
    const press = promptPressRef.current;
    if (!press || press.pointerId !== event.pointerId) return;

    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > LONG_PRESS_MOVE_PX) {
      clearPromptPress();
      if (revealedPrompt === press.message) setRevealedPrompt(null);
    }
  }

  function endPromptPress(event: ReactPointerEvent<HTMLDivElement>) {
    if (promptPressRef.current?.pointerId === event.pointerId) clearPromptPress();
  }

  function stopReply() {
    chatIdRef.current += 1;
    requestRef.current?.abort();
    requestRef.current = null;
    loadingRef.current = false;
    setIsLoading(false);
    setStreamed("");
    setIsSearching(false);
    setError("");
    setReplyIndex(null);
  }

  function newChat() {
    stopReply();
    clearPromptPress();
    setRevealedPrompt(null);
    setMessages([]);
    messagesRef.current = [];
    setInput("");
    setEditing(null);
    setCopyFeedback(null);

    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  }

  function sendMessage(prompt: string) {
    const userMessage = prompt.trim();

    if (!userMessage || editing || loadingRef.current || sessionLimitReached(messagesRef.current)) return;

    setInput("");
    void requestReply([...messagesRef.current, { role: "user", content: userMessage }]);
    requestAnimationFrame(() => scrollToBottom(containerRef.current, true));
  }

  function retryPrompt(index: number) {
    if (editing) return;
    const current = messagesRef.current;
    if (current[index]?.role === "user") {
      void requestReply(current.slice(0, index + 1), current);
    }
  }

  function editPrompt(index: number) {
    const prompt = messagesRef.current[index];
    if (prompt?.role !== "user") return;

    stopReply();
    clearPromptPress();
    setRevealedPrompt(null);
    setCopyFeedback(null);
    setEditing((draft) => draft?.index === index ? draft : { index, text: prompt.content });
  }

  function resendPrompt() {
    if (!editing || loadingRef.current) return;
    const content = editing.text.trim();
    if (!content) return;

    const current = messagesRef.current;
    const context: ChatMessage[] = [
      ...current.slice(0, editing.index),
      { role: "user", content },
    ];
    void requestReply(context, current);
  }

  async function copyMessage(message: ChatMessage, index: number) {
    const chatId = chatIdRef.current;
    const sourceLinks = message.sources?.map(({ id, title, url }) => `[${id}] ${title} — ${url}`);
    const text = sourceLinks?.length
      ? [message.content, "Sources", sourceLinks.join("\n")].join("\n\n")
      : message.content;

    try {
      await navigator.clipboard.writeText(text);
      if (chatId === chatIdRef.current) setCopyFeedback({ index, label: "Copied" });
    } catch {
      if (chatId === chatIdRef.current) setCopyFeedback({ index, label: "Copy failed" });
    }
  }

  async function requestReply(context: ChatMessage[], visibleMessages = context) {
    if (loadingRef.current) return;

    const index = context.length;
    const chatId = chatIdRef.current;
    const controller = new AbortController();
    requestRef.current = controller;

    loadingRef.current = true;

    setIsLoading(true);
    setError("");
    setStreamed("");
    setIsSearching(false);
    setReplyIndex(index);
    setCopyFeedback(null);
    messagesRef.current = visibleMessages;
    setMessages(visibleMessages);

    try {
      const response = await fetch(API_URL, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "Accept": "text/event-stream",
        },
        body: JSON.stringify({
          messages: context.map(({ role, content }) => ({ role, content })),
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
      let complete = false;
      let sources: ChatSource[] | undefined;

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

        if (payload.status === "searching" || payload.status === "thinking") {
          setIsSearching(payload.status === "searching");
        }
        if (payload.done === true) {
          complete = true;
          if (Array.isArray(payload.sources)) sources = payload.sources;
        }
        if (typeof payload.text === "string") {
          setIsSearching(false);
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

      if (!complete) {
        throw new Error("The reply was interrupted. Please try again.");
      }

      const withReply = [...visibleMessages];
      withReply[index - 1] = context[index - 1];
      const replaceCount = withReply[index]?.role === "assistant" ? 1 : 0;
      withReply.splice(index, replaceCount, { role: "assistant", content: full, sources });

      messagesRef.current = withReply;
      setMessages(withReply);
      setEditing(null);
      setStreamed("");

    } catch (caught) {
      if (chatId !== chatIdRef.current) return;

      setError(
        caught instanceof Error
          ? caught.message
          : "Something went wrong.",
      );

      setStreamed("");

    } finally {
      if (chatId === chatIdRef.current) {
        requestRef.current = null;
        loadingRef.current = false;
        setIsLoading(false);

        if (index === visibleMessages.length) {
          requestAnimationFrame(() => {
            if (chatId === chatIdRef.current) textareaRef.current?.focus();
          });
        }
      }
    }
  }

  return (
    <main
      className="app-scroll chat-layout flex flex-col overflow-y-auto bg-black text-white"
      onPointerDownCapture={(event) => {
        if (
          revealedPrompt &&
          event.target instanceof Element &&
          !event.target.closest("[data-prompt-actions-revealed]")
        ) {
          setRevealedPrompt(null);
        }
      }}
    >
      <SiteHeader>
        <button
          type="button"
          onClick={newChat}
          className="header-action interaction-focus"
        >
          + New chat
        </button>
      </SiteHeader>

      <div
        ref={containerRef}
        className="app-scroll flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain"
      >
        {messages.length === 0 && !isLoading && (
          <div className="m-auto w-full max-w-[760px] px-6 py-6 text-center motion-safe:animate-[rise_0.5s_ease-out_both] sm:px-10">
            <h1 className="mb-3 text-[clamp(30px,5.4vw,46px)] leading-[1.1] font-semibold tracking-tight">
              Ask anything.
            </h1>

            <p className="text-[15px] text-secondary">
              A quiet space for your thoughts and questions.
            </p>

            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.label}
                  type="button"
                  onClick={() => sendMessage(suggestion.prompt)}
                  className="prompt-chip interaction-focus"
                >
                  {suggestion.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mx-auto mt-auto flex w-full max-w-[760px] flex-col gap-6 px-6 pb-4 sm:px-10">
          {messages.map((message, index) => {
            const isPrompt = message.role === "user";
            const draft = isPrompt && editing?.index === index ? editing : null;
            const isEditingPrompt = draft !== null && !isLoading;
            const pressable = isPrompt && !isEditingPrompt;
            const actionsRevealed = revealedPrompt === message;
            const isRetrying = isLoading && !isPrompt && index === replyIndex;
            const isReplyForPrompt = isPrompt && index + 1 === replyIndex;
            const promptError = isReplyForPrompt ? error : "";
            const feedback = copyFeedback?.index === index ? copyFeedback.label : "";
            const shownMessage = draft && isLoading
              ? { ...message, content: draft.text.trim() }
              : message;

            return (
              <Fragment key={`${message.role}-${index}`}>
                <div
                  className={`${MESSAGE_CLASSES} ${isPrompt ? "prompt-message max-w-[85%] self-end" : ASSISTANT_MESSAGE_CLASSES}`}
                  data-prompt-actions-revealed={actionsRevealed ? "" : undefined}
                >
                  <div
                    className={isPrompt
                      ? `rounded-2xl border border-surface-border bg-surface px-4 py-3 ${pressable ? "prompt-pressable" : ""}`
                      : undefined}
                    onPointerDown={pressable ? (event) => startPromptPress(event, message) : undefined}
                    onPointerMove={pressable ? movePromptPress : undefined}
                    onPointerUp={pressable ? endPromptPress : undefined}
                    onPointerCancel={pressable ? endPromptPress : undefined}
                    onPointerLeave={pressable ? endPromptPress : undefined}
                    onContextMenu={pressable ? (event) => {
                      if ("pointerType" in event.nativeEvent && event.nativeEvent.pointerType === "mouse") return;
                      if (promptPressRef.current?.message === message || actionsRevealed) {
                        event.preventDefault();
                        clearPromptPress();
                        setRevealedPrompt(message);
                      }
                    } : undefined}
                  >
                    <div className="mb-1.5 text-xs font-medium text-secondary">
                      {isPrompt ? "You" : "GhostGPT"}
                    </div>

                    {isEditingPrompt ? (
                      <form
                        className="w-[min(28rem,67vw)]"
                        onSubmit={(event) => {
                          event.preventDefault();
                          resendPrompt();
                        }}
                      >
                        <textarea
                          autoFocus
                          aria-label="Edit prompt"
                          className="interaction-focus block min-h-20 w-full resize-y rounded-lg border border-control-border bg-transparent p-2 text-base text-white"
                          value={draft.text}
                          onChange={(event) => setEditing({ index, text: event.target.value })}
                          rows={3}
                          maxLength={10000}
                        />
                        <div className="mt-2 flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            className="header-action interaction-focus"
                            onClick={() => {
                              setEditing(null);
                              setError("");
                            }}
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="header-action interaction-focus disabled:opacity-50"
                            disabled={!draft.text.trim()}
                          >
                            Resend
                          </button>
                        </div>
                      </form>
                    ) : isRetrying && (streamed || editing?.index === index - 1) ? (
                      <StreamingReply text={streamed} isSearching={isSearching} />
                    ) : (
                      <div
                        className={PROSE_CLASSES}
                        dangerouslySetInnerHTML={{ __html: markdownToHtml(shownMessage.content) }}
                      />
                    )}

                    {!isRetrying && message.sources?.length ? (
                      <div className="mt-3 text-sm text-secondary">
                        <p className="font-medium">Sources</p>
                        <ul className="mt-1 space-y-1">
                          {message.sources.map(({ id, title, url }) => (
                            <li key={id} className="wrap-anywhere">
                              <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="interaction-focus underline underline-offset-2 hover:text-white"
                              >
                                [{id}] {title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </div>

                  {!isEditingPrompt && (
                    <div className={`mt-1 flex flex-wrap items-center gap-1 ${isPrompt ? "prompt-actions justify-end" : ""}`}>
                      <MessageAction
                        icon="copy"
                        label={isPrompt ? "Copy prompt" : "Copy answer"}
                        onClick={() => copyMessage(shownMessage, index)}
                        disabled={isRetrying}
                      />
                      {isPrompt && (
                        <>
                          <MessageAction
                            icon="edit"
                            label="Edit prompt"
                            onClick={() => editPrompt(index)}
                          />
                          <MessageAction
                            icon="retry"
                            label="Retry prompt"
                            onClick={() => retryPrompt(index)}
                            disabled={isLoading || editing !== null}
                          />
                        </>
                      )}
                      <span className="text-xs text-secondary" role="status">
                        {isReplyForPrompt && isLoading && hasReply && !editing ? "Retrying…" : feedback}
                      </span>
                    </div>
                  )}
                </div>

                {isReplyForPrompt && isLoading && !hasReply && (
                  <div className={`${MESSAGE_CLASSES} ${ASSISTANT_MESSAGE_CLASSES}`}>
                    <div className="mb-1.5 text-xs font-medium text-secondary">GhostGPT</div>
                    <StreamingReply text={streamed} isSearching={isSearching} />
                  </div>
                )}
                {promptError && (
                  <p className="self-end text-sm text-control-text" role="alert">{promptError}</p>
                )}
              </Fragment>
            );
          })}

          {limitReached && (
            <div className="mx-auto max-w-[440px] rounded-2xl border border-surface-border bg-surface px-6 py-4 text-center motion-safe:animate-[rise_0.25s_ease-out_both]">
              <p className="mb-3 text-sm text-control-text">
                You&apos;ve sent {SESSION_REQUEST_LIMIT} requests in this chat.
              </p>

              <button
                type="button"
                onClick={newChat}
                className="header-action interaction-focus"
              >
                Start a new chat
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[760px] shrink-0 px-6 pb-3 sm:px-10">
        {isLoading && isSearching && (
          <p className="mb-2 text-sm text-secondary" role="status">Searching the web…</p>
        )}
        <form
          className="composer"
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage(input);
          }}
        >
          <div className="flex items-end gap-3 px-3.5 py-2.5">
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
              aria-label="Ask GhostGPT anything"
              rows={1}
              maxLength={10000}
              disabled={limitReached || editing !== null}
              className="app-scroll chat-composer-field composer-field resize-none py-1.5 max-sm:text-base disabled:opacity-50"
            />

            <SendButton disabled={isLoading || limitReached || editing !== null} />
          </div>
        </form>

        <p className="mt-2 text-center text-[11px] text-muted">
          GhostGPT doesn&apos;t save your chat history and can make mistakes. Web lookups send search terms to Brave Search.
        </p>
      </div>
      <Footer compact />
    </main>
  );
}
