import { Routes, Route, Navigate } from "react-router-dom";
import Home from "@/pages/Home";
import Partecipa from "@/pages/Partecipa";
import Schermo from "@/pages/Schermo";
import QrPrint from "@/pages/QrPrint";
import Admin from "@/pages/Admin";
import { SignInPage, SignUpPage } from "@/pages/Auth";
import { useEffect } from "react";
import { useSiteTitle } from "@/lib/live";

export default function App() {
  const title = useSiteTitle();
  useEffect(() => { document.title = title; }, [title]);
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/partecipa" element={<Partecipa />} />
      <Route path="/schermo" element={<Schermo />} />
      <Route path="/qr" element={<QrPrint />} />
      <Route path="/admin" element={<Admin />} />
      <Route path="/sign-in/*" element={<SignInPage />} />
      <Route path="/sign-up/*" element={<SignUpPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
