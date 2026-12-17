import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { AdminDepartment } from "@secret-santa/shared";

export function Departments() {
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    setDepartments(await api<AdminDepartment[]>("/admin/departments"));
  }
  useEffect(() => {
    refresh().catch((e) => setError(e.message));
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/admin/departments", { method: "POST", body: { name } });
      setName("");
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not add department.");
    } finally {
      setBusy(false);
    }
  }

  async function rename(d: AdminDepartment) {
    const next = window.prompt("Department name", d.name);
    if (!next || next === d.name) return;
    try {
      await api(`/admin/departments/${d.id}`, { method: "PATCH", body: { name: next } });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not rename.");
    }
  }

  async function remove(d: AdminDepartment) {
    if (!window.confirm(`Delete "${d.name}"?`)) return;
    try {
      await api(`/admin/departments/${d.id}`, { method: "DELETE" });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete.");
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-4">Departments</h1>
      <form onSubmit={add} className="flex gap-2 mb-4">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="New department name"
          className="flex-1 rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
          required
        />
        <button
          disabled={busy}
          className="rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white font-medium px-4 py-2"
        >
          Add
        </button>
      </form>
      {error && (
        <p className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-800">{error}</p>
      )}
      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 text-sm text-gray-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Participants</th>
              <th className="px-4 py-3 w-40">Actions</th>
            </tr>
          </thead>
          <tbody>
            {departments.map((d) => (
              <tr key={d.id} className="border-t">
                <td className="px-4 py-3">{d.name}</td>
                <td className="px-4 py-3">{d.participantCount}</td>
                <td className="px-4 py-3">
                  <button onClick={() => rename(d)} className="text-blue-700 hover:underline mr-3">
                    Rename
                  </button>
                  <button onClick={() => remove(d)} className="text-red-700 hover:underline">
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {departments.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-gray-500">
                  No departments yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
