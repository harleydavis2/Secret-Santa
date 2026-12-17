import { api } from "../../lib/api";
import type { ParticipantMe } from "@secret-santa/shared";

export function Result({ me }: { me: ParticipantMe }) {
  const sel = me.selection;
  return (
    <div className="text-center pt-6">
      <div className="text-6xl mb-4" aria-hidden>🎉</div>
      <h1 className="text-2xl font-bold mb-2">Your gift is…</h1>
      <div className="rounded-2xl bg-emerald-500/20 border-2 border-emerald-300/60 px-6 py-8 mb-6">
        <div className="text-5xl font-extrabold tracking-widest text-emerald-200">
          {sel?.giftNumber ?? "—"}
        </div>
      </div>
      <p className="text-red-100 mb-8">
        Collect the physical gift labelled <strong>{sel?.giftNumber}</strong> — and
        enjoy the surprise, {me.name.split(" ")[0]}!
      </p>
      <button
        onClick={() => api("/participant/logout", { method: "POST" }).then(() => location.reload())}
        className="rounded-xl bg-white/10 hover:bg-white/20 px-6 py-3 font-medium transition-colors"
      >
        Done
      </button>
    </div>
  );
}
