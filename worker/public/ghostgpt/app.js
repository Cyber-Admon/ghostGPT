const meta = document.querySelector('meta[name="api-url"]');
const API_URL = meta
  ? meta.getAttribute("content")
  : "http://127.0.0.1:8000/chat";
const form = document.getElementById("chat-form");
const input = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const messagesContainer = document.getElementById("chat-messages");
const welcome = document.getElementById("welcome");
const newChatButton = document.getElementById("new-chat");

let messages = [];
let isLoading = false;

const SESSION_MESSAGE_LIMIT = 30;

function markdownToHtml(text) {
  text = text.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

  text = text.replace(/\*(?!\*)(.+?)\*(?!\*)/g, "<em>$1</em>");
  return text;
}

function renderMessage(role, content) {
  const messageElement = document.createElement("div");
  messageElement.className = `message ${role}`;

  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = role === "user" ? "You" : "GhostGPT";

  const text = document.createElement("div");
  text.innerHTML = markdownToHtml(content);

  messageElement.appendChild(label);
  messageElement.appendChild(text);

  messagesContainer.appendChild(messageElement);

  messagesContainer.scrollTop = messagesContainer.scrollHeight;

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
  messagesContainer.scrollTop = messagesContainer.scrollHeight;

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
  return typeof data.detail === "string"
    ? data.detail
    : "Something went wrong.";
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

    const events = buffer.split("\n\n");
    buffer = events.pop();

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

  const loadingElement = renderMessage("assistant", "Thinking...");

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
      messagesContainer.scrollTop = messagesContainer.scrollHeight;
    });

    messages.push({
      role: "assistant",
      content: reply,
    });

    if (sessionLimitReached()) {
      showSessionLimit();
    }
  } catch (error) {
    loadingElement.textContent = "Sorry, I couldn't respond. " + error.message;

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
  input.disabled = false;
  sendButton.disabled = false;
  form.classList.remove("disabled");
  input.focus();
}

form.addEventListener("submit", sendMessage);

newChatButton.addEventListener("click", newChat);

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
