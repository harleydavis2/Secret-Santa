/**
 * Maximum bipartite matching (Kuhn's augmenting-path algorithm).
 *
 * Left side: participants who still need a gift.
 * Right side: gifts still available.
 * Edge participant -> gift exists for every gift except the one that
 * participant owns (a participant may never receive their own gift).
 *
 * Returns true when every remaining participant can be assigned a gift.
 */
export function hasCompleteMatching(
  participants: { id: string; ownGiftId: string | null }[],
  giftIds: string[]
): boolean {
  if (participants.length === 0) return true;
  if (participants.length > giftIds.length) return false;

  // Adjacency: participant index -> candidate gift indices
  const adjacency = participants.map((p) =>
    giftIds
      .map((g, i) => (g === p.ownGiftId ? -1 : i))
      .filter((i) => i >= 0)
  );

  // matchTo[giftIndex] = participant index currently matched to that gift
  const matchTo = new Array<number>(giftIds.length).fill(-1);

  function tryAugment(pIdx: number, seen: boolean[]): boolean {
    for (const gIdx of adjacency[pIdx]) {
      if (seen[gIdx]) continue;
      seen[gIdx] = true;
      if (matchTo[gIdx] === -1 || tryAugment(matchTo[gIdx], seen)) {
        matchTo[gIdx] = pIdx;
        return true;
      }
    }
    return false;
  }

  let matched = 0;
  for (let p = 0; p < participants.length; p++) {
    if (tryAugment(p, new Array(giftIds.length).fill(false))) matched++;
    else return false; // early exit: one unmatched participant is enough
  }
  return matched === participants.length;
}
