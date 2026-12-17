import { useRef, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { ImportPreview } from "@secret-santa/shared";

export function ImportCsv() {
  const [csv, setCsv] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [result, setResult] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setCsv(await file.text());
    setPreview(null);
    setResult("");
    setError("");
  }

  async function runPreview() {
    if (!csv) return;
    setBusy(true);
    setError("");
    setResult("");
    try {
      setPreview(await api<ImportPreview>("/admin/import/preview", { method: "POST", body: { csv } }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Preview failed.");
      setPreview(null);
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!csv) return;
    setBusy(true);
    setError("");
    try {
      const r = await api<{ imported: number }>("/admin/import/confirm", {
        method: "POST",
        body: { csv }
      });
      setResult(`Imported ${r.imported} participants.`);
      setPreview(null);
      setCsv(null);
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Import participants</h1>
      <p className="text-gray-600 mb-4">
        Upload a CSV with columns:{" "}
        <code className="text-sm bg-gray-200 px-1 rounded">
          name, department, verification_method, email, mobile, gift_number
        </code>
      </p>

      <div className="bg-white rounded-xl shadow-sm p-5 mb-4">
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          onChange={onFile}
          className="block mb-4"
        />
        {fileName && <p className="text-sm text-gray-500 mb-3">File: {fileName}</p>}
        <div className="flex gap-3">
          <button
            onClick={runPreview}
            disabled={!csv || busy}
            className="rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium px-4 py-2"
          >
            {busy && !preview ? "Checking…" : "Preview"}
          </button>
          {preview && preview.errorCount === 0 && (
            <button
              onClick={confirm}
              disabled={busy}
              className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-medium px-4 py-2"
            >
              Confirm import of {preview.validCount} rows
            </button>
          )}
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-red-800">{error}</p>
      )}
      {result && (
        <p className="mb-4 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-emerald-800">
          {result}
        </p>
      )}

      {preview && (
        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <div className="px-4 py-3 text-sm text-gray-600 border-b">
            {preview.validCount} valid, {preview.errorCount} with errors — fix the file and upload again.
          </div>
          <table className="w-full text-left text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-4 py-2">Row</th>
                <th className="px-4 py-2">Name</th>
                <th className="px-4 py-2">Department</th>
                <th className="px-4 py-2">Method</th>
                <th className="px-4 py-2">Email</th>
                <th className="px-4 py-2">Mobile</th>
                <th className="px-4 py-2">Gift №</th>
                <th className="px-4 py-2">Errors</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.map((r) => (
                <tr key={r.row} className={`border-t ${r.errors.length ? "bg-red-50" : ""}`}>
                  <td className="px-4 py-2">{r.row}</td>
                  <td className="px-4 py-2">{r.name}</td>
                  <td className="px-4 py-2">{r.department}</td>
                  <td className="px-4 py-2">{r.verificationMethod}</td>
                  <td className="px-4 py-2">{r.email}</td>
                  <td className="px-4 py-2">{r.mobile}</td>
                  <td className="px-4 py-2">{r.giftNumber}</td>
                  <td className="px-4 py-2 text-red-700 whitespace-normal">
                    {r.errors.join(" ")}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
