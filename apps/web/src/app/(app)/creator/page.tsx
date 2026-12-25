import { PlannedModuleView } from "@/components/planned-module-view";

export default function CreatorStudioPage() {
  return (
    <PlannedModuleView
      title="Creator Studio"
      phase="Phase 4"
      summary="Universal brand-aware content workspace for individuals, creators, brands, and agencies."
      providerName="Sarvam LLM & Social Connectors"
      providerNote="Content generation activates in Phase 4 once SARVAM_API_KEY is configured. Unsupported social platforms receive export-ready packs."
      capabilities={[
        "Brand Voice Memory (approved tone, terminology, prohibited claims)",
        "One brief → LinkedIn, Instagram, video script, and blog outline",
        "Content calendar and Tier 3 publishing approval gate",
        "Export-ready drafts when direct publishing APIs are unavailable",
      ]}
    />
  );
}
