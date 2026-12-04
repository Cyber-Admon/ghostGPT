const meta = document.querySelector('meta[name="api-url"]');
const API_URL = meta ? meta.getAttribute("content") : "http://127.0.0.1:8000/chat";
const form = document.getElementById("chat-form");
const input = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const messagesContainer = document.getElementById("chat-messages");
const welcome = document.getElementById("welcome");
const newChatButton = document.getElementById("new-chat");
const chatContainer = document.querySelector(".chat-container");
const suggestions = document.getElementById("suggestions");

const TYPING_HTML = '<span class="typing" aria-label="GhostGPT is typing"><i></i><i></i><i></i></span>';


if (window.visualViewport) {
  const syncHeight = () => {
    document.documentElement.style.setProperty(
      "--app-height",
      window.visualViewport.height + "px"
    );
    window.scrollTo(0, 0);
  };
  window.visualViewport.addEventListener("resize", syncHeight);
  syncHeight();
}

let messages = [];
let isLoading = false;

// A session ends after this many messages (user + assistant combined).
// Keep this in sync with the server's ChatRequest max_length.
const SESSION_MESSAGE_LIMIT = 30;

// Scroll the chat to the bottom. When not forced (streaming updates),
// only do it if the reader is already near the bottom, so scrolling up
// to re-read isn't interrupted.
function scrollToBottom(force = false) {
  const distance =
    chatContainer.scrollHeight - chatContainer.scrollTop - chatContainer.clientHeight;
  if (force || distance < 140) {
    chatContainer.scrollTop = chatContainer.scrollHeight;
  }
}

// Grow the textarea with its content, up to the CSS max-height.
function autosize() {
  input.style.height = "auto";
  input.style.height = input.scrollHeight + "px";
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Inline formatting: `code`, **bold**, *italic*. Escapes HTML first.
function inlineMarkdown(text) {
  text = escapeHtml(text);
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*(?!\s)(.+?)\*(?!\*)/g, "<em>$1</em>");
  return text;
}

// Block formatting: paragraphs, line breaks, lists, headings, code blocks.
// Safe to call on partial text while a reply is still streaming.
function markdownToHtml(text) {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out = [];
  let paragraph = [];
  let list = null;
  let code = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push("<p>" + paragraph.map(inlineMarkdown).join("<br>") + "</p>");
      paragraph = [];
    }
  };

  const flushList = () => {
    if (list) {
      const items = list.items.map((item) => `<li>${inlineMarkdown(item)}</li>`);
      out.push(`<${list.type}>${items.join("")}</${list.type}>`);
      list = null;
    }
  };

  const addListItem = (type, item) => {
    flushParagraph();
    if (!list || list.type !== type) {
      flushList();
      list = { type, items: [] };
    }
    list.items.push(item);
  };

  for (const line of lines) {
    if (code !== null) {
      if (/^```/.test(line)) {
        out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        code = null;
      } else {
        code.push(line);
      }
      continue;
    }

    if (/^```/.test(line)) {
      flushParagraph();
      flushList();
      code = [];
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    let match;

    if ((match = line.match(/^#{1,6}\s+(.*)/))) {
      flushParagraph();
      flushList();
      out.push(`<h4>${inlineMarkdown(match[1])}</h4>`);
    } else if ((match = line.match(/^\s*[-*\u2022]\s+(.*)/))) {
      addListItem("ul", match[1]);
    } else if ((match = line.match(/^\s*\d+[.)]\s+(.*)/))) {
      addListItem("ol", match[1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }

  // A code block still open (reply is mid-stream): show what we have.
  if (code !== null) {
    out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  }

  flushParagraph();
  flushList();
  return out.join("");
}

function renderMessage(role, content) {
  const messageElement = document.createElement("div");
  messageElement.className = `message ${role}`;

  const label = document.createElement("div");
  label.className = "message-label";

  const name = document.createElement("span");
  name.textContent = role === "user" ? "You" : "GhostGPT";
  label.appendChild(name);

  const text = document.createElement("div");
  text.className = "message-text";
  text.innerHTML = markdownToHtml(content);

  if (role === "assistant") {
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "copy-btn";
    copy.textContent = "Copy";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text.innerText);
        copy.textContent = "Copied";
      } catch {
        copy.textContent = "Couldn't copy";
      }
      setTimeout(() => (copy.textContent = "Copy"), 1500);
    });
    label.appendChild(copy);
  }

  messageElement.appendChild(label);
  messageElement.appendChild(text);
  messagesContainer.appendChild(messageElement);

  scrollToBottom(true);

  return text;
}

function sessionLimitReached() {
  return messages.length >= SESSION_MESSAGE_LIMIT;
}

function showSessionLimit() {
  if (document.getElementById("session-limit")) return;

  const notice = document.createElement("div");
  notice.id = "session-limit";
  notice.className = "session-limit";

  const text = document.createElement("p");
  text.textContent = "You have reached your session limit.";

  const cta = document.createElement("button");
  cta.type = "button";
  cta.className = "session-limit-cta";
  cta.textContent = "Start a new chat";
  cta.addEventListener("click", newChat);

  notice.appendChild(text);
  notice.appendChild(cta);
  messagesContainer.appendChild(notice);
  scrollToBottom(true);

  input.disabled = true;
  sendButton.disabled = true;
  form.classList.add("disabled");
}

function errorMessage(response, data) {
  if (response.status === 429) {
    const wait = Number(response.headers.get("Retry-After")) || 0;
    return wait
      ? `You're sending messages too quickly. Please wait ${wait}s and try again.`
      : "You're sending messages too quickly. Please wait a moment and try again.";
  }
  return typeof data.detail === "string" ? data.detail : "Something went wrong.";
}

async function readStream(response, onUpdate) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let full = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });

    // SSE events are separated by a blank line.
    const events = buffer.split("\n\n");
    buffer = events.pop(); // keep the incomplete tail for the next chunk

    for (const evt of events) {
      if (!evt.startsWith("data:")) continue;
      const payload = JSON.parse(evt.slice(5));

      if (payload.error) throw new Error(payload.error);
      if (payload.text) {
        full += payload.text;
        onUpdate(full);
      }
    }
  }

  if (!full) throw new Error("The AI returned an empty response.");
  return full;
}

async function sendMessage(event) {
  event.preventDefault();

  const userMessage = input.value.trim();

  if (!userMessage || isLoading) return;

  if (sessionLimitReached()) {
    showSessionLimit();
    return;
  }

  isLoading = true;
  sendButton.disabled = true;

  welcome.style.display = "none";

  renderMessage("user", userMessage);

  messages.push({
    role: "user",
    content: userMessage,
  });

  input.value = "";
  autosize();

  const loadingElement = renderMessage("assistant", "");
  loadingElement.innerHTML = TYPING_HTML;

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: messages,
      }),
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(errorMessage(response, data));
    }

    const reply = await readStream(response, (text) => {
      loadingElement.innerHTML = markdownToHtml(text);
      scrollToBottom();
    });

    loadingElement.parentElement.classList.add("done");

    messages.push({
      role: "assistant",
      content: reply,
    });

    if (sessionLimitReached()) {
      showSessionLimit();
    }
  } catch (error) {
    loadingElement.textContent = "Sorry, I couldn't respond. " + error.message;
    loadingElement.parentElement.classList.add("error");

    messages.pop();
  } finally {
    isLoading = false;
    if (!sessionLimitReached()) {
      sendButton.disabled = false;
      input.focus();
    }
  }
}

function newChat() {
  messages = [];
  messagesContainer.innerHTML = "";
  welcome.style.display = "block";
  input.value = "";
  autosize();
  input.disabled = false;
  sendButton.disabled = false;
  form.classList.remove("disabled");
  input.focus();
}

form.addEventListener("submit", sendMessage);

newChatButton.addEventListener("click", newChat);

input.addEventListener("input", autosize);

suggestions.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-prompt]");
  if (!button) return;
  input.value = button.dataset.prompt;
  autosize();
  form.requestSubmit();
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    form.requestSubmit();
  }
});