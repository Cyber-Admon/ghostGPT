import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { GHOST_ICON } from "../components/GhostIcon";

type PrivacySection = {
  heading: string;
  paragraphs: string[];
};

export default function PrivacyPolicy() {
  const sections: PrivacySection[] = [
    {
      heading: "Overview of GhostGPT",
      paragraphs: [
        "GhostGPT is a conversational AI that provides a private space for you to share thoughts, questions, and ideas you might not feel comfortable discussing with people you know. It is designed for people who want to explore difficult decisions, personal matters, business ideas, or random thoughts without building a continuing profile or leaving a saved chat history.",
      ],
    },
    {
      heading: "Information processed when using the service",
      paragraphs: [
        "When you send a message to GhostGPT, that message text and the context of our conversation (the messages you've exchanged in the current session) are sent to a third-party AI provider (Google Gemini) to generate a response. No other personal data is collected or stored as part of the GhostGPT service.",
      ],
    },
    {
      heading: "How messages are sent to the AI provider to generate responses",
      paragraphs: [
        "Each message you type is transmitted over the internet to the Google Gemini API for processing. The AI provider receives your message, generates a response based on the GhostGPT system prompt and conversation context, and sends the reply back to your browser. GhostGPT does not process or store your messages on its own servers beyond what is necessary to display the current conversation.",
      ],
    },
    {
      heading: "The use of IP addresses for rate limiting",
      paragraphs: [
        "GhostGPT uses IP addresses for rate limiting to prevent abuse of the service. Your IP address is used solely to determine whether you have exceeded the permitted number of requests within a given time window. GhostGPT does not store, log, or use IP addresses for any other purpose, including tracking, profiling, or analytics.",
      ],
    },
    {
      heading: "GhostGPT's lack of saved chat history and conversational memory",
      paragraphs: [
        "GhostGPT does not maintain conversational memory between chats. A conversation is not saved after the page is refreshed or a new chat is started. When you refresh the browser or begin a new conversation, all message history from the previous session is lost and not retained. GhostGPT does not build a continuing profile of the user across sessions.",
      ],
    },
    {
      heading: "What happens when a user refreshes or starts a new conversation",
      paragraphs: [
        "When you refresh the browser or start a new chat, the current conversation state is discarded. GhostGPT does not persist messages to a database, so nothing from the previous session carries over. Each new session begins fresh with no memory of earlier conversations.",
      ],
    },
    {
      heading: "Third-party AI provider processing",
      paragraphs: [
        "Messages sent to Google Gemini are processed by Google's systems in accordance with Google's own privacy policies and terms of service. GhostGPT does not control how the AI provider processes or stores messages after they are sent. GhostGPT does not claim end-to-end encryption or guarantee that the provider discards messages after processing.",
      ],
    },
    {
      heading: "Privacy limitations and what users should understand before sharing sensitive information",
      paragraphs: [
        "GhostGPT provides a private space where chat history is not saved between sessions, but it is not a fully anonymous or confidential communication channel. Messages are sent to a third-party AI provider, which may retain or process them according to its own policies. IP addresses are used for rate limiting. Users should avoid sharing passwords, API keys, financial details, or other highly sensitive information in GhostGPT conversations. GhostGPT is not a substitute for professional advice in medical, legal, or financial matters.",
      ],
    },
  ];

  return (
    <main className="app-scroll h-dvh overflow-y-auto bg-black text-white">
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
          Privacy Policy
        </h1>

        <div className="mt-10 space-y-8 text-[15px] leading-relaxed text-[#b0b0b0] [&_a]:text-white [&_a]:underline [&_a]:underline-offset-2">
          {sections.map((section, index) => (
            <div key={index} className="mb-6">
              <h2 className="text-[18px] font-medium text-white mb-3">
                {section.heading}
              </h2>
              {section.paragraphs.map((paragraph, pIndex) => (
                <p key={pIndex} className="mb-4">
                  {paragraph}
                </p>
              ))}
            </div>
          ))}
        </div>

        <footer className="shrink-0 border-t border-[#1a1a1a] px-6 py-5 sm:px-10">
          <div className="mx-auto flex max-w-[680px] flex-col items-center gap-2 text-center text-[12px] text-[#6a6a6a] sm:flex-row sm:justify-between sm:text-left">
            <span>
              Created by{" "}
              <a
                href="https://thebrandadmon.xyz"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#b8b8b8] underline-offset-2 hover:text-white hover:underline"
              >
                Abdulmalik Adebayo Omoniyi
              </a>
            </span>

            <nav className="flex items-center gap-4">
              <Link to="/" className="hover:text-white">
                Privacy Policy
              </Link>
              <Link to="/terms" className="hover:text-white">
                Terms of Use
              </Link>
            </nav>

            <span>© 2026 GhostGPT. All rights reserved.</span>
          </div>
        </footer>
      </article>
    </main>
  );
}