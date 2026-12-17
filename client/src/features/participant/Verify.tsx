import { useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { ParticipantMe, ParticipantSearchResult } from "@secret-santa/shared";

export function Verify({
  participant,
  onBack,
  onVerified
}: {
  participant: ParticipantSearchResult;
  onBack: () => void;
  onVerified: (p: ParticipantMe) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isEmail = participant.verificationMethod === "EMAIL";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const me = await api<ParticipantMe>("/participant/verify", {
        method: "POST",
        body: { participantId: participant.id, value }
      });
      onVerified(me);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button onClick={onBack} className="text-red-200 mb-4 underline">
        ← Not {participant.name}? Go back
      </button>
      <h1 className="text-2xl font-bold mb-1">Hello, {participant.name}</h1>
      <p className="text-red-100 mb-6">
        {isEmail
          ? "Enter the email address you registered with."
          : "Enter the mobile number you registered with."}
      </p>
      <form onSubmit={submit}>
        <label className="block text-sm font-medium mb-2" htmlFor="verify-input">
          {isEmail ? "Email address" : "Mobile number"}
        </label>
        <input
          id="verify-input"
          autoFocus
          type={isEmail ? "email" : "tel"}
          inputMode={isEmail ? "email" : "tel"}
          autoComplete={isEmail ? "email" : "tel"}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="w-full rounded-xl px-4 py-3 text-lg text-gray-900 mb-4 focus:outline-none focus:ring-4 focus:ring-emerald-300"
          required
        />
        {error && (
          <p role="alert" className="mb-4 rounded-lg bg-red-950/60 border border-red-300/40 px-4 py-3 text-red-100">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !value.trim()}
          className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/20 disabled:cursor-not-allowed text-white text-lg font-semibold py-4 transition-colors"
        >
          {busy ? "Checking…" : "Verify"}
        </button>
      </form>
    </div>
  );
}
