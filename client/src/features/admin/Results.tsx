import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { AdminResultRow } from "@secret-santa/shared";

export function Results() {
  const [rows, setRows] = useState<AdminResultRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AdminResultRow[]>("/admin/results").then(setRows).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-red-700">{error}</p>;
  if (!rows) return <p className="text-gray-500">Loading…</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-2xl font-bold">Results</h1>
        <a
          href="/api/admin/results/export"
          className="rounded-lg bg-red-700 hover:bg-red-600 text-white font-medium px-4 py-2"
        >
          Export CSV
        </a>
      </div>
      <p className="text-sm text-gray-500 mb-4">
        This mapping is admin-only. Do not share it before the reveal.
      </p>
      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-left whitespace-nowrap">
          <thead className="bg-gray-50 text-sm text-gray-600">
            <tr>
              <th className="px-4 py-3">Participant</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Gift brought</th>
              <th className="px-4 py-3">Gift selected</th>
              <th className="px-4 py-3">Selected at</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t">
                <td className="px-4 py-3 font-medium">{r.participantName}</td>
                <td className="px-4 py-3">{r.departmentName}</td>
                <td className="px-4 py-3">{r.giftBrought}</td>
                <td className="px-4 py-3">{r.giftSelected ?? "—"}</td>
                <td className="px-4 py-3">
                  {r.selectedAt ? new Date(r.selectedAt).toLocaleString() : "—"}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-6 text-center text-gray-500">
                  No participants registered.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
