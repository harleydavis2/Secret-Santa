import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError } from "../../lib/api";
import type { GiftAvailability, ParticipantMe, SelectionResult } from "@secret-santa/shared";

export function Boxes({
  me,
  onSelected
}: {
  me: ParticipantMe;
  onSelected: (s: SelectionResult) => void;
}) {
  const [availability, setAvailability] = useState<GiftAvailability | null>(null);
  const [pending, setPending] = useState<string | null>(null); // box awaiting confirm
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const polling = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      setAvailability(await api<GiftAvailability>("/gifts/availability"));
    } catch {
      // keep the last known availability on transient errors
    }
  }, []);

  useEffect(() => {
    refresh();
    polling.current = setInterval(refresh, 5000);
    return () => {
      if (polling.current) clearInterval(polling.current);
    };
  }, [refresh]);

  async function confirmPick(giftId: string) {
    setConfirming(true);
    setError("");
    try {
      const res = await api<{ selection: SelectionResult }>("/participant/selection", {
        method: "POST",
        body: { giftId }
      });
      onSelected(res.selection);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Could not complete your pick.");
      setPending(null);
      refresh();
    } finally {
      setConfirming(false);
    }
  }

  if (!availability) {
    return <p className="text-center text-red-100">Loading the gift boxes…</p>;
  }

  const available = new Set(availability.availableGiftIds);
  // Render a stable box grid: total boxes, opaque ids, taken ones greyed out.
  const boxes = availability.availableGiftIds.concat(
    // placeholders for already-taken boxes keep the grid size honest
    Array.from({ length: availability.selectedCount }, (_, i) => `taken-${i}`)
  );

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Pick a mystery box, {me.name.split(" ")[0]}</h1>
      <p className="text-red-100 mb-6">
        {availability.availableGiftIds.length} of {availability.totalGifts} boxes remain.
        One of them is yours — choose carefully!
      </p>
      {error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-950/60 border border-red-300/40 px-4 py-3 text-red-100">
          {error}
        </p>
      )}
      <div className="grid grid-cols-3 gap-3">
        {boxes.map((id, i) => {
          const isAvailable = available.has(id);
          const isPending = pending === id;
          return (
            <button
              key={id}
              disabled={!isAvailable}
              onClick={() => setPending(id)}
              aria-label={isAvailable ? `Mystery box ${i + 1}, available` : `Box ${i + 1}, already taken`}
              className={[
                "aspect-square rounded-xl flex items-center justify-center text-4xl border-2 transition-all",
                isAvailable
                  ? isPending
                    ? "bg-amber-400/30 border-amber-300 scale-105"
                    : "bg-white/10 border-white/25 hover:bg-emerald-400/30 hover:border-emerald-300 hover:scale-105 cursor-pointer"
                  : "bg-white/5 border-white/10 opacity-40 cursor-not-allowed"
              ].join(" ")}
            >
              <span aria-hidden>{isAvailable ? "🎁" : "📦"}</span>
            </button>
          );
        })}
      </div>

      {pending && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/70 flex items-center justify-center px-4 z-10"
        >
          <div className="bg-red-900 border border-white/20 rounded-2xl p-6 w-full max-w-sm text-center">
            <div className="text-5xl mb-3" aria-hidden>🎁</div>
            <h2 className="text-xl font-bold mb-2">Open this box?</h2>
            <p className="text-red-100 mb-6">
              Your pick is <strong>final</strong> — you can&apos;t change it afterwards.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setPending(null)}
                disabled={confirming}
                className="flex-1 rounded-xl bg-white/10 hover:bg-white/20 py-3 font-medium transition-colors"
              >
                Go back
              </button>
              <button
                onClick={() => confirmPick(pending)}
                disabled={confirming}
                className="flex-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 py-3 font-semibold transition-colors"
              >
                {confirming ? "Opening…" : "Open it!"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
