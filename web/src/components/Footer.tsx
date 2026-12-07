import { Link } from "react-router-dom";

export default function Footer({ compact = false }: { compact?: boolean }) {
  return (
    <footer className={`shrink-0 border-t border-divider px-6 sm:px-10 ${compact ? "py-2.5 sm:py-3" : "py-5"}`}>
      <div className={`mx-auto flex max-w-[1100px] flex-col items-center text-center text-[12px] text-muted sm:flex-row sm:justify-between ${compact ? "gap-1 sm:gap-3" : "gap-3"}`}>
        <a
          href="https://thebrandadmon.xyz"
          target="_blank"
          rel="noopener noreferrer"
          className="interaction-focus text-secondary underline-offset-2 transition-colors hover:text-white hover:underline"
        >
          Abdulmalik Adebayo Omoniyi
        </a>

        <nav aria-label="Legal" className="flex items-center justify-center gap-4">
          <Link to="/privacy" className="interaction-focus transition-colors hover:text-white">
            Privacy Policy
          </Link>
          <Link to="/terms" className="interaction-focus transition-colors hover:text-white">
            Terms of Use
          </Link>
        </nav>

        <span>© {new Date().getFullYear()} GhostGPT. All rights reserved.</span>
      </div>
    </footer>
  );
}
