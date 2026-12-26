"""Phase 6 Finance & Billing tests: arithmetic checks, isolation, reminders, Doc AI."""

from __future__ import annotations

from unittest.mock import patch

from fastapi.testclient import TestClient


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_invoice_arithmetic_duplicate_isolation_and_reminder_gate(client: TestClient) -> None:
    retail = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    creator = client.post("/api/v1/auth/demo", json={"account": "creator"}).json()["access_token"]

    res = client.post(
        "/api/v1/finance/invoices",
        json={
            "invoice_number": "inv-2026-001",
            "customer_name": "Deshmukh Interiors",
            "due_date": "2027-01-10",
            "tax_rate_pct": 18,
            "items": [
                {"description": "Smart LED Panel 12W", "quantity": 10, "unit_price_inr": 849},
                {"description": "Surge Strip 25A", "quantity": 2, "unit_price_inr": 1290},
            ],
        },
        headers=_auth(retail),
    )
    assert res.status_code == 201
    inv = res.json()
    assert inv["invoice_number"] == "INV-2026-001"
    # Server-verified math: 8490 + 2580 = 11070; 18% GST = 1992.60; total = 13062.60
    assert inv["subtotal_inr"] == 11070.0
    assert inv["tax_inr"] == 1992.6
    assert inv["total_inr"] == 13062.6
    assert inv["status"] == "draft"

    # Duplicate invoice number rejected inside same workspace.
    dup = client.post(
        "/api/v1/finance/invoices",
        json={
            "invoice_number": "INV-2026-001",
            "customer_name": "Duplicate Test",
            "items": [{"description": "Item", "quantity": 1, "unit_price_inr": 100}],
        },
        headers=_auth(retail),
    )
    assert dup.status_code == 409

    # Cross-tenant isolation: Creator cannot queue reminder or mark Retail's invoice paid.
    assert (
        client.post(
            f"/api/v1/finance/invoices/{inv['id']}/mark-paid", headers=_auth(creator)
        ).status_code
        == 404
    )

    rem = client.post(
        f"/api/v1/finance/invoices/{inv['id']}/queue-reminder", headers=_auth(retail)
    )
    assert rem.status_code == 200
    assert rem.json()["status"] == "awaiting_approval"

    paid = client.post(f"/api/v1/finance/invoices/{inv['id']}/mark-paid", headers=_auth(retail))
    assert paid.status_code == 200
    assert paid.json()["status"] == "paid"

    # Cannot queue reminder on already-paid invoice.
    rem_after = client.post(
        f"/api/v1/finance/invoices/{inv['id']}/queue-reminder", headers=_auth(retail)
    )
    assert rem_after.status_code == 409


def test_parse_invoice_document_with_mocked_doc_ai(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]

    bad_type = client.post(
        "/api/v1/finance/parse-invoice",
        files={"file": ("note.txt", b"hello", "text/plain")},
        headers=_auth(token),
    )
    assert bad_type.status_code == 400

    with patch(
        "app.api.v1.finance.SarvamDocumentAIAdapter.extract_invoice",
        return_value={
            "job_id": "doc-job-001",
            "status": "verified",
            "model": "sarvam-vision-v1",
            "extracted": {"invoice_number": "OCR-99", "total_amount": 5000},
            "requires_human_review": True,
            "note": "OCR output is a draft — always verify arithmetic before issuing.",
        },
    ):
        ok = client.post(
            "/api/v1/finance/parse-invoice",
            files={"file": ("bill.pdf", b"%PDF-1.4 dummy", "application/pdf")},
            headers=_auth(token),
        )
    assert ok.status_code == 200
    assert ok.json()["requires_human_review"] is True
    assert ok.json()["model"] == "sarvam-vision-v1"
