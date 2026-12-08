export type Role = "user" | "assistant";

export type ChatSource = {
  id: number;
  title: string;
  url: string;
};

export type ChatMessage = {
  role: Role;
  content: string;
  sources?: ChatSource[];
};

export const SESSION_REQUEST_LIMIT = 30;

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function inlineMarkdown(text: string): string {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*(?!\s)(.+?)\*(?!\*)/g, "<em>$1</em>");
  return html;
}

export function markdownToHtml(text: string): string {
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  const out: string[] = [];
  let paragraph: string[] = [];
  let list: { type: "ul" | "ol"; items: string[] } | null = null;
  let code: string[] | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      out.push(`<p>${paragraph.map(inlineMarkdown).join("<br>")}</p>`);
      paragraph = [];
    }
  };

  const flushList = () => {
    if (list) {
      const items = list.items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join("");
      out.push(`<${list.type}>${items}</${list.type}>`);
      list = null;
    }
  };

  const addListItem = (type: "ul" | "ol", item: string) => {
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

    let match: RegExpMatchArray | null;

    if ((match = line.match(/^#{1,6}\s+(.*)/))) {
      flushParagraph();
      flushList();
      out.push(`<h4>${inlineMarkdown(match[1])}</h4>`);
    } else if ((match = line.match(/^\s*[-*•]\s+(.*)/))) {
      addListItem("ul", match[1]);
    } else if ((match = line.match(/^\s*\d+[.)]\s+(.*)/))) {
      addListItem("ol", match[1]);
    } else {
      flushList();
      paragraph.push(line);
    }
  }

  if (code !== null) {
    out.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  }

  flushParagraph();
  flushList();
  return out.join("");
}

export function errorMessage(status: number, retryAfter: string | null, detail: unknown): string {
  if (status === 429) {
    const wait = Number(retryAfter) || 0;
    return wait
      ? `You're sending messages too quickly. Please wait ${wait}s and try again.`
      : "You're sending messages too quickly. Please wait a moment and try again.";
  }
  return typeof detail === "string" ? detail : "Something went wrong.";
}
