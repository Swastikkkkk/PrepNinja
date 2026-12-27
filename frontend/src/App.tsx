import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Shell from "./components/Shell";
import Home from "./pages/Home";
import Interview from "./pages/Interview";
import CodingSetup from "./pages/CodingSetup";
import Resume from "./pages/Resume";
import Results from "./pages/Results";

const Coding = lazy(() => import("./pages/Coding"));
const Progress = lazy(() => import("./pages/Progress"));

const Wait = () => <div className="min-h-[70dvh]" />;

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Shell>
        <Suspense fallback={<Wait />}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/interview" element={<Interview />} />
            <Route path="/results" element={<Results />} />
            <Route path="/coding" element={<CodingSetup />} />
            <Route path="/coding/round" element={<Coding />} />
            <Route path="/resume" element={<Resume />} />
            <Route path="/progress" element={<Progress />} />
            {/* addresses from before the redesign */}
            <Route path="/interview-flow" element={<Navigate to="/interview" replace />} />
            <Route path="/interview-set" element={<Navigate to="/coding" replace />} />
            <Route path="/ats-checker" element={<Navigate to="/resume" replace />} />
            <Route path="/dashboard" element={<Navigate to="/progress" replace />} />
            <Route path="/admin" element={<Navigate to="/results" replace />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Shell>
    </BrowserRouter>
  );
}
