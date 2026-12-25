import { PlannedModuleView } from "@/components/planned-module-view";

export default function AutomationsPage() {
  return (
    <PlannedModuleView
      title="Automations"
      phase="Phase 5"
      summary="Scheduled workflows, Daily Business Pulse jobs, retries, and idempotency tracking."
      providerName="Redis + Celery Worker"
      providerNote="Background workers and Redis are not running in this local Phase 1 environment. Use docker-compose.yml when enabling Phase 5 scheduling."
      capabilities={[
        "Daily Business Pulse scheduled reporting job",
        "Idempotency keys for outbound messages and scheduled runs",
        "Retry policies with backoff and visible failure states",
        "Cross-agent handoff triggers with approval policies",
      ]}
    />
  );
}
