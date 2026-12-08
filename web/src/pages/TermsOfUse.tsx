import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { GHOST_ICON } from "../components/GhostIcon";

type TermsSection = {
  heading: string;
  paragraphs: string[];
};

export default function TermsOfUse() {
  const sections: TermsSection[] = [
    {
      heading: "Introduction and acceptance of terms",
      paragraphs: [
        "These Terms of Use govern your use of GhostGPT, a conversational AI service. By accessing or using GhostGPT, you agree to these terms. If you do not agree to any part of these terms, you may not access or use the service.",
      ],
    },
    {
      heading: "Description of the GhostGPT service",
      paragraphs: [
        "GhostGPT is a lightweight conversational AI that allows users to ask questions, think through ideas, and explore thoughts in a private space. The service is designed for personal, non-commercial use and does not retain chat history or conversational memory between sessions.",
      ],
    },
    {
      heading: "Acceptable use",
      paragraphs: [
        "You agree to use GhostGPT for lawful purposes only. Acceptable use includes asking questions, thinking through decisions, exploring ideas, and using the service as a private conversational space. You may not use the service for any purpose that violates applicable law or these terms.",
      ],
    },
    {
      heading: "Prohibited use",
      paragraphs: [
        "The following uses of GhostGPT are prohibited: — Generating code, documents, or designs (GhostGPT does not do that yet). — Sharing or transmitting content that violates applicable law. — Attempting to bypass rate limits or other security measures. — Using the service for surveillance, tracking, or building profiles of other individuals. — Using the service to generate content that promotes harm, violence, or illegal activity.",
      ],
    },
    {
      heading: "AI-generated response limitations",
      paragraphs: [
        "GhostGPT uses a third-party AI provider (Google Gemini) to generate responses. The accuracy, completeness, and reliability of AI-generated responses are not guaranteed. GhostGPT does not verify the correctness of responses and disclaims liability for any decisions or actions taken based on AI output. Responses may be incomplete, incorrect, or unsuitable for your purpose.",
      ],
    },
    {
      heading: "User responsibility when relying on AI-generated information",
      paragraphs: [
        "Users are responsible for evaluating the accuracy and suitability of AI-generated responses. GhostGPT does not provide professional advice in medical, legal, financial, or other specialized domains. Do not rely on AI-generated information for critical decisions without independent verification from qualified professionals.",
      ],
    },
    {
      heading: "Third-party AI provider involvement",
      paragraphs: [
        "GhostGPT uses Google Gemini as its AI provider. Messages you send are transmitted to Google's systems for processing. GhostGPT does not control how Google processes, stores, or retains messages. Google's own privacy policies and terms of service apply to your use of its AI services.",
      ],
    },
    {
      heading: "Service availability and possible interruptions",
      paragraphs: [
        "GhostGPT is provided on an as-is basis without guarantees of uninterrupted availability. The service may be temporarily unavailable due to maintenance, technical issues, or rate limiting. GhostGPT does not commit to any specific uptime or availability target.",
      ],
    },
    {
      heading: "Limitation of liability",
      paragraphs: [
        "GhostGPT and its creator disclaim all liability for any direct, indirect, incidental, special, consequential, or punitive damages arising out of or in connection with your use of the service, including but not limited to reliance on AI-generated information, service interruptions, or unauthorized access. Some jurisdictions may not allow the exclusion of certain warranties or limitations of liability, so some of the above may not apply to you.",
      ],
    },
    {
      heading: "Changes to the service and terms",
      paragraphs: [
        "GhostGPT reserves the right to modify the service, these terms, or any operational aspects at any time without prior notice. Your continued use of the service after any changes constitutes acceptance of the new terms. You should review these terms periodically for updates.",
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
          Terms of Use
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