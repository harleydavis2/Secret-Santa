import { useEffect, useState } from "react";
import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { api } from "../../lib/api";
import { Dashboard } from "../../features/admin/Dashboard";
import { RunEvent } from "../../features/admin/RunEvent";
import { Departments } from "../../features/admin/Departments";
import { Participants } from "../../features/admin/Participants";
import { ImportCsv } from "../../features/admin/ImportCsv";
import { Gifts } from "../../features/admin/Gifts";
import { Results } from "../../features/admin/Results";

const NAV = [
  { to: "/admin", label: "Dashboard", end: true },
  { to: "/admin/run", label: "Run event" },
  { to: "/admin/departments", label: "Departments" },
  { to: "/admin/participants", label: "Participants" },
  { to: "/admin/import", label: "Import" },
  { to: "/admin/gifts", label: "Gifts" },
  { to: "/admin/results", label: "Results" }
];

export function AdminApp() {
  const [state, setState] = useState<"loading" | "ok" | "denied">("loading");
  const navigate = useNavigate();

  useEffect(() => {
    api<{ authenticated: boolean }>("/admin/me")
      .then((r) => setState(r.authenticated ? "ok" : "denied"))
      .catch(() => setState("denied"));
  }, []);

  if (state === "loading") {
    return <div className="min-h-dvh flex items-center justify-center text-gray-500">Loading…</div>;
  }
  if (state === "denied") return <Navigate to="/admin/login" replace />;

  return (
    <div className="min-h-dvh bg-gray-100">
      <header className="bg-red-800 text-white">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-bold">🎁 Secret Santa — Admin</span>
          <button
            onClick={() => api("/admin/logout", { method: "POST" }).then(() => navigate("/admin/login"))}
            className="text-sm text-red-100 hover:text-white underline"
          >
            Sign out
          </button>
        </div>
        <nav className="max-w-6xl mx-auto px-4 flex gap-1 overflow-x-auto">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `px-3 py-2 text-sm rounded-t-lg whitespace-nowrap ${
                  isActive ? "bg-gray-100 text-red-900 font-semibold" : "text-red-100 hover:bg-red-700"
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-6">
        <Routes>
          <Route index element={<Dashboard />} />
          <Route path="run" element={<RunEvent />} />
          <Route path="departments" element={<Departments />} />
          <Route path="participants" element={<Participants />} />
          <Route path="import" element={<ImportCsv />} />
          <Route path="gifts" element={<Gifts />} />
          <Route path="results" element={<Results />} />
        </Routes>
      </main>
    </div>
  );
}
