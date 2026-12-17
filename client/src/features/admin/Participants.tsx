import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { AdminDepartment, AdminParticipant, VerificationMethod } from "@secret-santa/shared";

interface FormState {
  id: string | null;
  name: string;
  departmentId: string;
  verificationMethod: VerificationMethod;
  email: string;
  mobile: string;
  giftNumber: string;
}

const EMPTY: FormState = {
  id: null,
  name: "",
  departmentId: "",
  verificationMethod: "EMAIL",
  email: "",
  mobile: "",
  giftNumber: ""
};

export function Participants() {
  const [participants, setParticipants] = useState<AdminParticipant[]>([]);
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [q, setQ] = useState("");
  const [deptFilter, setDeptFilter] = useState("");
  const [form, setForm] = useState<FormState | null>(null);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (deptFilter) params.set("departmentId", deptFilter);
    const [p, d] = await Promise.all([
      api<AdminParticipant[]>(`/admin/participants?${params}`),
      api<AdminDepartment[]>("/admin/departments")
    ]);
    setParticipants(p);
    setDepartments(d);
  }

  useEffect(() => {
    const t = setTimeout(() => refresh().catch((e) => setError(e.message)), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, deptFilter]);

  function openCreate() {
    setForm({ ...EMPTY, departmentId: departments[0]?.id ?? "" });
    setFormError("");
  }

  function openEdit(p: AdminParticipant) {
    setForm({
      id: p.id,
      name: p.name,
      departmentId: p.departmentId,
      verificationMethod: p.verificationMethod,
      email: p.email ?? "",
      mobile: p.mobile ?? "",
      giftNumber: p.giftNumber ?? ""
    });
    setFormError("");
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setFormError("");
    const body = {
      name: form.name,
      departmentId: form.departmentId,
      verificationMethod: form.verificationMethod,
      email: form.verificationMethod === "EMAIL" ? form.email : null,
      mobile: form.verificationMethod === "MOBILE" ? form.mobile : null,
      giftNumber: form.giftNumber
    };
    try {
      if (form.id) {
        await api(`/admin/participants/${form.id}`, { method: "PATCH", body });
      } else {
        await api("/admin/participants", { method: "POST", body });
      }
      setForm(null);
      await refresh();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not save participant.");
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: AdminParticipant) {
    if (!window.confirm(`Remove ${p.name}? Their gift will be removed too.`)) return;
    try {
      await api(`/admin/participants/${p.id}`, { method: "DELETE" });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not remove.");
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h1 className="text-2xl font-bold">Participants</h1>
        <button
          onClick={openCreate}
          className="rounded-lg bg-red-700 hover:bg-red-600 text-white font-medium px-4 py-2"
        >
          + Add participant
        </button>
      </div>

      <div className="flex gap-2 mb-4 flex-wrap">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name…"
          className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
        />
        <select
          value={deptFilter}
          onChange={(e) => setDeptFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-red-500"
        >
          <option value="">All departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{d.name}</option>
          ))}
        </select>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-800">{error}</p>
      )}

      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-left whitespace-nowrap">
          <thead className="bg-gray-50 text-sm text-gray-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Department</th>
              <th className="px-4 py-3">Verify via</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Gift №</th>
              <th className="px-4 py-3">Picked?</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {participants.map((p) => (
              <tr key={p.id} className="border-t">
                <td className="px-4 py-3 font-medium">{p.name}</td>
                <td className="px-4 py-3">{p.departmentName}</td>
                <td className="px-4 py-3">{p.verificationMethod}</td>
                <td className="px-4 py-3">{p.email ?? p.mobile ?? "—"}</td>
                <td className="px-4 py-3">{p.giftNumber ?? "—"}</td>
                <td className="px-4 py-3">{p.hasSelected ? "✓" : ""}</td>
                <td className="px-4 py-3">
                  <button onClick={() => openEdit(p)} className="text-blue-700 hover:underline mr-3">
                    Edit
                  </button>
                  <button onClick={() => remove(p)} className="text-red-700 hover:underline">
                    Remove
                  </button>
                </td>
              </tr>
            ))}
            {participants.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-6 text-center text-gray-500">
                  No participants found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {form && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center px-4 z-10">
          <form
            onSubmit={save}
            className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md"
          >
            <h2 className="text-lg font-semibold mb-4">
              {form.id ? "Edit participant" : "Add participant"}
            </h2>

            <label className="block text-sm font-medium mb-1">Full name</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 mb-3"
              required
            />

            <label className="block text-sm font-medium mb-1">Department</label>
            <select
              value={form.departmentId}
              onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 mb-3"
              required
            >
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>

            <label className="block text-sm font-medium mb-1">Verification method</label>
            <div className="flex gap-4 mb-3">
              {(["EMAIL", "MOBILE"] as const).map((m) => (
                <label key={m} className="flex items-center gap-2">
                  <input
                    type="radio"
                    checked={form.verificationMethod === m}
                    onChange={() => setForm({ ...form, verificationMethod: m })}
                  />
                  {m === "EMAIL" ? "Email" : "Mobile"}
                </label>
              ))}
            </div>

            {form.verificationMethod === "EMAIL" ? (
              <>
                <label className="block text-sm font-medium mb-1">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 mb-3"
                  required
                />
              </>
            ) : (
              <>
                <label className="block text-sm font-medium mb-1">Mobile (with country code)</label>
                <input
                  type="tel"
                  value={form.mobile}
                  onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                  className="w-full rounded-lg border border-gray-300 px-3 py-2 mb-3"
                  required
                />
              </>
            )}

            <label className="block text-sm font-medium mb-1">Gift number they brought</label>
            <input
              value={form.giftNumber}
              onChange={(e) => setForm({ ...form, giftNumber: e.target.value })}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 mb-4"
              required
            />

            {formError && (
              <p className="mb-4 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
                {formError}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setForm(null)}
                className="flex-1 rounded-lg bg-gray-100 hover:bg-gray-200 py-2.5 font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-lg bg-red-700 hover:bg-red-600 disabled:opacity-50 text-white py-2.5 font-semibold"
              >
                {busy ? "Saving…" : "Save"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
