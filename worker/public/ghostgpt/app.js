const meta = document.querySelector('meta[name="api-url"]');
const API_URL = meta ? meta.getAttribute("content") : "http://127.0.0.1:8000/chat";
const form = document.getElementById("chat-form");
const input = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const messagesContainer = document.getElementById("chat-messages");
const welcome = document.getElementById("welcome");
const newChatButton = document.getElementById("new-chat");

let messages = [];
let isLoading = false;

// Maximum number of messages to keep in session history
const MAX_MESSAGES = 1000;

// Warning threshold - show warning at 90% of limit
const WARNING_THRESHOLD = 900;

function markdownToHtml(text) {
  // Convert **bold** to <strong>
  text = text.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Convert *italic* to <em> (but not if already part of **)
  text = text.replace(/\*(?!\*)(.+?)\*(?!\*)/g, '<em>$1</em>');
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

async function sendMessage(event) {
  event.preventDefault();

  const userMessage = input.value.trim();

  if (!userMessage || isLoading) return;

  isLoading = true;
  sendButton.disabled = true;

  welcome.style.display = "none";

  renderMessage("user", userMessage);

  messages.push({
    role: "user",
    content: userMessage,
  });

  // Check and show warning if approaching limit
  if (messages.length >= WARNING_THRESHOLD) {
    // You could add UI feedback here, e.g., show a banner
    console.log(`Warning: Approaching message limit of ${MAX_MESSAGES}`);
  }

  // Trim messages if exceeding limit
  if (messages.length > MAX_MESSAGES) {
    messages = messages.slice(-MAX_MESSAGES);
    // Show warning that limit was reached
    console.log(`Limit reached: Trimmed messages to ${MAX_MESSAGES}`);
  }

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

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.detail || "Something went wrong.");
    }

    loadingElement.innerHTML = markdownToHtml(data.reply);

    messages.push({
      role: "assistant",
      content: data.reply,
    });

    // Check and show warning if approaching limit
    if (messages.length >= WARNING_THRESHOLD) {
      // You could add UI feedback here, e.g., show a banner
      console.log(`Warning: Approaching message limit of ${MAX_MESSAGES}`);
    }

    // Trim messages if exceeding limit
    if (messages.length > MAX_MESSAGES) {
      messages = messages.slice(-MAX_MESSAGES);
      // Show warning that limit was reached
      console.log(`Limit reached: Trimmed messages to ${MAX_MESSAGES}`);
    }
  } catch (error) {
    loadingElement.textContent = "Sorry, I couldn't respond. " + error.message;

    messages.pop();
  } finally {
    isLoading = false;
    sendButton.disabled = false;
    input.focus();
  }
}

function newChat() {
  messages = [];
  messagesContainer.innerHTML = "";
  welcome.style.display = "block";
  input.value = "";
}

form.addEventListener("submit", sendMessage);

newChatButton.addEventListener("click", newChat);

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
