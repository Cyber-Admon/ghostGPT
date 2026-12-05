import { useEffect } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import Landing from "./pages/Landing";
import Chat from "./pages/Chat";

export default function App() {
  const navigate = useNavigate();

  useEffect(() => {
    if (sessionStorage.getItem("ghostgpt-open-chat") === "1") {
      sessionStorage.removeItem("ghostgpt-open-chat");
      navigate("/chat", { replace: true });
    }
  }, [navigate]);

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/chat" element={<Chat />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}