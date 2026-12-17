import type { PublicEvent } from "@secret-santa/shared";

export function Landing({ event, onStart }: { event: PublicEvent; onStart: () => void }) {
  const open = event.status === "ACTIVE" || event.status === "PAUSED" || event.status === "COMPLETED";
  return (
    <div className="text-center pt-8">
      <div className="text-6xl mb-4" aria-hidden>🎁</div>
      <h1 className="text-3xl font-bold mb-2">{event.name}</h1>
      <p className="text-red-100 mb-8">
        Find your name, verify it&apos;s really you, then pick a mystery box to
        discover which gift is yours.
      </p>
      {event.status === "PAUSED" && (
        <p className="mb-4 rounded-lg bg-amber-500/20 border border-amber-300/40 px-4 py-3 text-amber-100">
          The event is temporarily paused — you can still sign in, but picking
          a box will resume shortly.
        </p>
      )}
      {!open && event.status !== "PAUSED" && (
        <p className="mb-4 rounded-lg bg-white/10 px-4 py-3 text-red-100">
          The event is not open yet. Come back when the organisers announce it!
        </p>
      )}
      <button
        onClick={onStart}
        disabled={!open}
        className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/20 disabled:cursor-not-allowed text-white text-lg font-semibold py-4 transition-colors"
      >
        Start
      </button>
    </div>
  );
}
