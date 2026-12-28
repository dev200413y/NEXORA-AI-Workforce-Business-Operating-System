"""Tests for glm5.3 Store Builder and Vyapar-Lite (Khata, Tax Summary, CSV, Stock-from-Bill)."""

from __future__ import annotations

from typing import Any

from fastapi.testclient import TestClient


def _auth_header(client: TestClient) -> dict[str, str]:
    r = client.post("/api/v1/auth/demo", json={"workspace": "retail"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_khata_tax_csv_and_stock_from_bill(client: TestClient) -> None:
    headers = _auth_header(client)

    # 1. Add customer Udhaar + partial payment
    r1 = client.post(
        "/api/v1/vyapar/khata",
        headers=headers,
        json={
            "party_name": "Ramesh Kirana",
            "party_type": "customer",
            "entry_type": "credit_sale",
            "amount_inr": 1200,
            "note": "Monthly ration",
        },
    )
    assert r1.status_code == 201
    r2 = client.post(
        "/api/v1/vyapar/khata",
        headers=headers,
        json={
            "party_name": "Ramesh Kirana",
            "party_type": "customer",
            "entry_type": "payment_received",
            "amount_inr": 500,
        },
    )
    assert r2.status_code == 201

    khata = client.get("/api/v1/vyapar/khata", headers=headers)
    assert khata.status_code == 200
    body = khata.json()
    assert body["total_receivable_inr"] == 700.0
    assert body["parties"][0]["balance_due_inr"] == 700.0

    # 2. Add supplier bill items directly into stock (+ record ITC)
    sb = client.post(
        "/api/v1/vyapar/stock-from-bill",
        headers=headers,
        json={
            "supplier": "Metro Wholesale",
            "tax_inr": 90,
            "total_inr": 590,
            "items": [{"name": "Tata Salt 1kg", "qty": 20, "rate_inr": 25}],
        },
    )
    assert sb.status_code == 200
    assert sb.json()["added_skus"] == 1

    # 3. Create an invoice & check GST delta + CSV export
    tax_before = client.get("/api/v1/vyapar/tax-summary", headers=headers).json()
    inv = client.post(
        "/api/v1/finance/invoices",
        headers=headers,
        json={
            "invoice_number": "VY-TEST-01",
            "customer_name": "Ramesh Kirana",
            "tax_rate_pct": 18,
            "items": [{"description": "LED Bulb 9W", "quantity": 10, "unit_price_inr": 100}],
        },
    )
    assert inv.status_code == 201

    tax = client.get("/api/v1/vyapar/tax-summary", headers=headers)
    assert tax.status_code == 200
    t = tax.json()
    assert round(t["total_output_gst_inr"] - tax_before["total_output_gst_inr"], 2) == 180.0
    assert round(t["cgst_collected_inr"] - tax_before["cgst_collected_inr"], 2) == 90.0
    assert t["estimated_input_gst_inr"] == 90.0
    assert t["estimated_net_gst_payable_inr"] == round(t["total_output_gst_inr"] - 90.0, 2)

    csv_resp = client.get("/api/v1/vyapar/tax-export.csv", headers=headers)
    assert csv_resp.status_code == 200
    assert "CGST (INR),SGST (INR)" in csv_resp.text
    assert "VY-TEST-01" in csv_resp.text


def test_store_builder_publishes_to_public_storefront(
    client: TestClient, monkeypatch: Any
) -> None:
    headers = _auth_header(client)

    def fake_glm(**kwargs: Any) -> tuple[dict[str, Any], str, int]:
        del kwargs
        return (
            {
                "store_name": "Prakriti Organic Kirana",
                "hero_headline": "Fresh Organic Goods Daily",
                "tagline": "30-min doorstep delivery across Jaipur.",
                "business_type": "organic_kirana",
                "primary_color": "#1E6F5C",
                "bg_color": "#F3FAF7",
                "accent_color": "#E67E22",
                "delivery_badge": "30-min delivery",
                "cta_label": "Order on WhatsApp",
                "whatsapp_number": "+919999999999",
                "announcement": "Flat 10% off first order!",
                "highlights": ["Farm fresh", "No plastic", "MRP transparent"],
                "categories": ["Staples & Dals", "Cold-Pressed Oils"],
                "showcase_products": [
                    {
                        "name": "Organic Toor Dal",
                        "category": "Staples & Dals",
                        "price_inr": 185,
                        "unit": "1 kg",
                        "badge": "Fresh",
                        "description": "Unpolished farm dal.",
                    }
                ],
                "faqs": [{"q": "Delivery time?", "a": "30 minutes locally."}],
            },
            "glm5.3",
            420,
        )

    monkeypatch.setattr("app.api.v1.builder.generate_store_with_glm", fake_glm)
    gen = client.post(
        "/api/v1/builder/generate-store",
        headers=headers,
        json={"prompt": "Organic kirana store with sage green theme", "model": "glm5.3"},
    )
    assert gen.status_code == 200
    assert gen.json()["model_id"] == "glm5.3"

    pub = client.get("/api/v1/storefront/kaveri-retail-demo")
    assert pub.status_code == 200
    cfg = pub.json()["store_config"]
    assert cfg["store_name"] == "Prakriti Organic Kirana"
    assert cfg["hero_headline"] == "Fresh Organic Goods Daily"
    assert cfg["primary_color"] == "#1E6F5C"
    assert len(cfg["showcase_products"]) == 1
    assert cfg["showcase_products"][0]["name"] == "Organic Toor Dal"
