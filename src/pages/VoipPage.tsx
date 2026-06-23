import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { VoipDialer } from "../components/voip/VoipDialer";
import type { VoipDialTarget } from "../lib/voip/types";

export function VoipPage() {
  const [params] = useSearchParams();
  const [target] = useState<VoipDialTarget>(() => ({
    number: params.get("number") ?? undefined,
    leadName: params.get("name") ?? undefined,
    leadId: params.get("lead") ? Number(params.get("lead")) : undefined,
    teamUser: params.get("user") ?? undefined,
  }));

  return (
    <div className="voip-page">
      <header className="voip-page-header">
        <p className="admin-page-kicker">Phone</p>
        <h1 className="admin-page-title">Pure Capital VoIP</h1>
        <p className="admin-page-lead">
          Call prospects on real phone numbers, receive inbound calls on your business line, plus team and browser conference options.
        </p>
      </header>
      <div className="voip-page-dialer">
        <VoipDialer target={target} embedded />
      </div>
    </div>
  );
}
