import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api";
import type {
  ParticipantMe,
  ParticipantSearchResult,
  PublicEvent
} from "@secret-santa/shared";
import { Landing } from "../features/participant/Landing";
import { FindName } from "../features/participant/FindName";
import { Verify } from "../features/participant/Verify";
import { Boxes } from "../features/participant/Boxes";
import { Result } from "../features/participant/Result";

type Step = "loading" | "landing" | "find" | "verify" | "boxes" | "result" | "closed";

export function ParticipantFlow() {
  const [step, setStep] = useState<Step>("loading");
  const [event, setEvent] = useState<PublicEvent | null>(null);
  const [chosen, setChosen] = useState<ParticipantSearchResult | null>(null);
  const [me, setMe] = useState<ParticipantMe | null>(null);
  const [loadError, setLoadError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const ev = await api<PublicEvent>("/event/public");
        setEvent(ev);
        try {
          const existing = await api<ParticipantMe>("/participant/me");
          setMe(existing);
          setStep(existing.selection ? "result" : "boxes");
          return;
        } catch {
          // no live session — fall through to landing
        }
        setStep(ev.status === "CLOSED" ? "closed" : "landing");
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Could not load the event.");
        setStep("closed");
      }
    })();
  }, []);

  const onVerified = useCallback((p: ParticipantMe) => {
    setMe(p);
    setStep(p.selection ? "result" : "boxes");
  }, []);

  if (step === "loading") {
    return (
      <Shell>
        <p className="text-center text-red-100">Loading…</p>
      </Shell>
    );
  }

  return (
    <Shell>
      {step === "landing" && event && (
        <Landing event={event} onStart={() => setStep("find")} />
      )}
      {step === "closed" && (
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-3">Secret Santa</h1>
          <p className="text-red-100">
            {loadError || "This event is now closed. Thank you for taking part!"}
          </p>
        </div>
      )}
      {step === "find" && (
        <FindName
          onPick={(p) => {
            setChosen(p);
            setStep("verify");
          }}
        />
      )}
      {step === "verify" && chosen && (
        <Verify
          participant={chosen}
          onBack={() => setStep("find")}
          onVerified={onVerified}
        />
      )}
      {step === "boxes" && me && (
        <Boxes
          me={me}
          onSelected={(sel) => {
            setMe({ ...me, selection: sel });
            setStep("result");
          }}
        />
      )}
      {step === "result" && me && <Result me={me} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-gradient-to-b from-red-900 via-red-800 to-emerald-950 text-white flex flex-col items-center px-4 py-8">
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
