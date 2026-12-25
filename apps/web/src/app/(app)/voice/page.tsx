import { PlannedModuleView } from "@/components/planned-module-view";

export default function VoicePage() {
  return (
    <PlannedModuleView
      title="Voice & Calls"
      phase="Phase 5"
      summary="Inbound/outbound calling adapter with Sarvam Saaras v4 STT and Bulbul v4-flash TTS."
      providerName="Sarvam Speech & Telephony"
      providerNote="SARVAM_API_KEY and TELEPHONY_* credentials are not set. No fake calls or audio responses are generated."
      capabilities={[
        "Saaras v4 speech-to-text (REST ≤ 30s, realtime WS, batch up to 2 hrs)",
        "Bulbul v4-flash low-latency speech synthesis across 11 Indian languages",
        "Call transcript references linked to customer timelines",
        "Consent, opt-out, and quiet-hours checks before production calling",
      ]}
    />
  );
}
