import { useCallback, useRef } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import Landing from "./pages/Landing";
import Chat from "./pages/Chat";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import TermsOfUse from "./pages/TermsOfUse";

export default function App() {
  const navigate = useNavigate();

  const pendingPrompt = useRef("");

  function openChat(prompt = "") {
    pendingPrompt.current = prompt;
    navigate("/chat");
  }

  const takeInitialPrompt = useCallback(() => {
    const prompt = pendingPrompt.current;
    pendingPrompt.current = "";
    return prompt;
  }, []);

  return (
    <Routes>
      <Route path="/" element={<Landing openChat={openChat} />} />
      <Route path="/chat" element={<Chat takeInitialPrompt={takeInitialPrompt} />} />
      <Route path="/privacy" element={<PrivacyPolicy />} />
      <Route path="/terms" element={<TermsOfUse />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}