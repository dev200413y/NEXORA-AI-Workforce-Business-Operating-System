import { PlannedModuleView } from "@/components/planned-module-view";

export default function InboxPage() {
  return (
    <PlannedModuleView
      title="Unified Inbox"
      phase="Phase 4"
      summary="Consolidated view for email, support conversations, WhatsApp, and call transcripts."
      providerName="Gmail / WhatsApp / Telephony"
      providerNote="External messaging connectors are not configured. OAuth credentials and approval policies are required before live syncing or sending."
      capabilities={[
        "Thread filters across Email, Support, Phone, and WhatsApp",
        "Conversation-to-Workflow conversion into leads or tickets",
        "Draft replies queued safely behind Tier 3 approval",
        "Human handoff with concise conversation context",
      ]}
    />
  );
}
