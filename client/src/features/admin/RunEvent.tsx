import { useEffect, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { AdminDashboard, ValidationReport } from "@secret-santa/shared";

export function RunEvent() {
  const [dash, setDash] = useState<AdminDashboard | null>(null);
  const [report, setReport] = useState<ValidationReport | null>(null);
  const [qr, setQr] = useState<{ url: string; dataUrl: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  async function refresh() {
    setDash(await api<AdminDashboard>("/admin/dashboard"));
  }

  useEffect(() => {
    refresh().catch((e) => setError(e.message));
    api<{ url: string; dataUrl: string }>("/admin/event/qr").then(setQr).catch(() => {});
  }, []);

  async function act(action: string, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(action);
    setError("");
    try {
      await api(`/admin/event/${action}`, { method: "POST" });
      await refresh();
      if (action === "validate") {
        setReport(await api<ValidationReport>("/admin/event/validate", { method: "POST" }));
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Action failed.");
    } finally {
      setBusy("");
    }
  }

  async function runValidation() {
    setBusy("validate");
    setError("");
    try {
      const r = await api<ValidationReport>("/admin/event/validate", { method: "POST" });
      setReport(r);
      await refresh();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Validation failed.");
    } finally {
      setBusy("");
    }
  }

  if (!dash) return <p className="text-gray-500">Loading…</p>;
  const s = dash.event.status;

  return (
    <div className="space-y-6">
      <section className="bg-white rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-4">Readiness check</h2>
        <button
          onClick={runValidation}
          disabled={!!busy}
          className="rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-medium px-4 py-2"
        >
          {busy === "validate" ? "Checking…" : "Run validation"}
        </button>
        {report && (
          <div className="mt-4">
            {report.ok ? (
              <p className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-emerald-800">
                All checks pass — the event is ready to start.
              </p>
            ) : (
              <ul className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-800 space-y-1 list-disc list-inside">
                {report.issues.map((i, idx) => (
                  <li key={idx}>{i.message}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </section>

      <section className="bg-white rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-4">Event controls</h2>
        {error && (
          <p className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-800">{error}</p>
        )}
        <div className="flex gap-3 flex-wrap">
          <button
            onClick={() => act("start", "Start the event now? Participants will be able to pick gifts.")}
            disabled={!!busy || s !== "READY"}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium px-4 py-2"
          >
            Start
          </button>
          <button
            onClick={() => act("pause")}
            disabled={!!busy || s !== "ACTIVE"}
            className="rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-white font-medium px-4 py-2"
          >
            Pause
          </button>
          <button
            onClick={() => act("resume")}
            disabled={!!busy || s !== "PAUSED"}
            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium px-4 py-2"
          >
            Resume
          </button>
          <button
            onClick={() => act("close", "Close the event? No further selections will be possible.")}
            disabled={!!busy || !["ACTIVE", "PAUSED", "COMPLETED"].includes(s)}
            className="rounded-lg bg-gray-700 hover:bg-gray-600 disabled:opacity-40 text-white font-medium px-4 py-2"
          >
            Close
          </button>
        </div>
        <p className="mt-3 text-sm text-gray-500">
          While paused you can still add or fix participants for late arrivals.
        </p>
      </section>

      <section className="bg-white rounded-xl shadow-sm p-5">
        <h2 className="text-lg font-semibold mb-2">Participant QR code</h2>
        <p className="text-sm text-gray-500 mb-4">
          Everyone scans this one code to open the event page.
        </p>
        {qr ? (
          <div>
            <img src={qr.dataUrl} alt={`QR code for ${qr.url}`} className="w-48 h-48 border rounded-lg" />
            <p className="mt-2 text-sm text-gray-600 break-all">{qr.url}</p>
          </div>
        ) : (
          <p className="text-gray-500">QR unavailable.</p>
        )}
      </section>
    </div>
  );
}
