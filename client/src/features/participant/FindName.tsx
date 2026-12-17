import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { ParticipantSearchResult } from "@secret-santa/shared";

export function FindName({ onPick }: { onPick: (p: ParticipantSearchResult) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ParticipantSearchResult[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        setResults(await api<ParticipantSearchResult[]>(`/participants/search?q=${encodeURIComponent(q)}`));
        setError("");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Search failed.");
      } finally {
        setLoading(false);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [q]);

  return (
    <div>
      <h1 className="text-2xl font-bold mb-1">Who are you?</h1>
      <p className="text-red-100 mb-4">Search for your name, then tap it.</p>
      <input
        autoFocus
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Type your name…"
        className="w-full rounded-xl px-4 py-3 text-lg text-gray-900 mb-4 focus:outline-none focus:ring-4 focus:ring-emerald-300"
      />
      {error && <p className="mb-3 text-amber-200">{error}</p>}
      <ul className="space-y-2">
        {results.map((p) => (
          <li key={p.id}>
            <button
              onClick={() => onPick(p)}
              className="w-full text-left rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 px-4 py-3 transition-colors"
            >
              <span className="block text-lg font-medium">{p.name}</span>
              <span className="block text-sm text-red-200">
                {p.departmentName}
                {p.alreadySelected ? " · already picked" : ""}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {!loading && results.length === 0 && !error && (
        <p className="text-red-200">No matching names — check the spelling.</p>
      )}
    </div>
  );
}
