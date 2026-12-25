import { PlannedModuleView } from "@/components/planned-module-view";

export default function FinancePage() {
  return (
    <PlannedModuleView
      title="Finance & Billing"
      phase="Later phase"
      summary="Structured invoices, quotations, expenses, and Document AI extraction validation."
      providerName="Sarvam Document AI & Accounting"
      providerNote="Invoice parsing activates with sarvam-vision-v1 once configured. Fund transfers, refunds, and bank credentials (Tier 4) are excluded from autonomous execution."
      capabilities={[
        "Structured invoice creation with arithmetic checks",
        "Sarvam Document AI (sarvam-vision-v1) field extraction",
        "Overdue reminder drafts gated by Approval Inbox",
        "Verified payment status updates only (never guessed from OCR)",
      ]}
    />
  );
}
