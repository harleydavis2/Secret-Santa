import { useEffect, useState } from "react";
import { api } from "../../lib/api";
import type { AdminGift } from "@secret-santa/shared";

export function Gifts() {
  const [gifts, setGifts] = useState<AdminGift[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<AdminGift[]>("/admin/gifts").then(setGifts).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="text-red-700">{error}</p>;
  if (!gifts) return <p className="text-gray-500">Loading…</p>;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">Gifts</h1>
      <p className="text-sm text-gray-500 mb-4">
        Gift ownership is visible to admins only — never to participants.
      </p>
      <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
        <table className="w-full text-left whitespace-nowrap">
          <thead className="bg-gray-50 text-sm text-gray-600">
            <tr>
              <th className="px-4 py-3">Gift №</th>
              <th className="px-4 py-3">Brought by</th>
              <th className="px-4 py-3">Picked?</th>
            </tr>
          </thead>
          <tbody>
            {gifts.map((g) => (
              <tr key={g.id} className="border-t">
                <td className="px-4 py-3 font-medium">{g.giftNumber}</td>
                <td className="px-4 py-3">{g.ownerName}</td>
                <td className="px-4 py-3">{g.selectedByParticipantId ? "✓" : ""}</td>
              </tr>
            ))}
            {gifts.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-6 text-center text-gray-500">
                  No gifts registered.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
