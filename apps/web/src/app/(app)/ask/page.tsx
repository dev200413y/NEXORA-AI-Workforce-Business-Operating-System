import { PlannedModuleView } from "@/components/planned-module-view";

export default function AskPage() {
  return (
    <PlannedModuleView
      title="Ask NEXORA"
      phase="Phase 2–3"
      summary="Central natural-language front door that plans work, calls typed tools, and verifies outcomes."
      providerName="Sarvam Token Factory (Chat V2)"
      providerNote="SARVAM_API_KEY is not configured in the backend environment. No simulated AI answers are returned here."
      capabilities={[
        "Intent detection & multi-agent routing (Core Orchestrator)",
        "Grounded product availability & low-stock queries",
        "Optional CRM activity creation with ledger verification",
        "Prompt-injection defense treating retrieved text as untrusted data",
      ]}
    />
  );
}
