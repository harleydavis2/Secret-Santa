import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { AdminDashboard } from "@secret-santa/shared";

const STATUS_STYLE: Record<string, string> = {
  DRAFT: "bg-gray-200 text-gray-800",
  READY: "bg-blue-100 text-blue-800",
  ACTIVE: "bg-emerald-100 text-emerald-800",
  PAUSED: "bg-amber-100 text-amber-800",
  COMPLETED: "bg-purple-100 text-purple-800",
  CLOSED: "bg-gray-300 text-gray-700"
};

export function Dashboard() {
  const [dash, setDash] = useState<AdminDashboard | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = () =>
      api<AdminDashboard>("/admin/dashboard").then(setDash).catch((e) => setError(e.message));
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  if (error) return <p className="text-red-700">{error}</p>;
  if (!dash) return <p className="text-gray-500">Loading…</p>;

  const cards = [
    { label: "Departments", value: dash.counts.departments },
    { label: "Participants", value: dash.counts.participants },
    { label: "Gifts", value: dash.counts.gifts },
    { label: "Selected", value: dash.counts.selections },
    { label: "Remaining", value: dash.counts.remaining }
  ];

  return (
    <div>
      <div className="flex items-center gap-3 mb-6 flex-wrap">
        <h1 className="text-2xl font-bold text-gray-900">{dash.event.name}</h1>
        <span className={`px-3 py-1 rounded-full text-sm font-semibold ${STATUS_STYLE[dash.event.status]}`}>
          {dash.event.status}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
        {cards.map((c) => (
          <div key={c.label} className="bg-white rounded-xl shadow-sm p-4">
            <div className="text-3xl font-bold text-gray-900">{c.value}</div>
            <div className="text-sm text-gray-500">{c.label}</div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl shadow-sm p-4">
        <div className="flex justify-between text-sm text-gray-600 mb-2">
          <span>Selection progress</span>
          <span>{dash.counts.percentComplete}%</span>
        </div>
        <div className="h-3 rounded-full bg-gray-200 overflow-hidden">
          <div
            className="h-full bg-emerald-500 transition-all"
            style={{ width: `${dash.counts.percentComplete}%` }}
          />
        </div>
      </div>
    </div>
  );
}
