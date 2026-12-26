"""Tests for Samvaad kirana webhooks: storefront hours/contact, expiry alerts & reorder."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi.testclient import TestClient


def test_samvaad_kirana_product_expiry_and_reorder_alerts(client: TestClient) -> None:
    soon = (date.today() + timedelta(days=3)).isoformat()
    past = (date.today() - timedelta(days=2)).isoformat()

    add_soon = client.post(
        "/api/v1/samvaad/tools/add-product",
        json={
            "workspace_slug": "kaveri-retail-demo",
            "name": "Amul Dahi 400g",
            "price_inr": 35,
            "stock_qty": 3,
            "reorder_level": 10,
            "category": "Dairy",
            "unit": "packs",
            "expiry_date": soon,
            "shop_hours": "7 AM – 10 PM",
            "shop_phone": "+91-98200-11223",
            "shop_city": "Pune",
        },
    )
    assert add_soon.status_code == 201
    assert add_soon.json()["expiry_status"] == "expiring_soon"
    assert add_soon.json()["days_to_expiry"] == 3

    add_expired = client.post(
        "/api/v1/samvaad/tools/add-product",
        json={
            "workspace_slug": "kaveri-retail-demo",
            "name": "Whole Wheat Bread",
            "price_inr": 45,
            "stock_qty": 2,
            "reorder_level": 5,
            "category": "Bakery",
            "expiry_date": past,
        },
    )
    assert add_expired.status_code == 201
    assert add_expired.json()["expiry_status"] == "expired"

    alerts = client.get("/api/v1/samvaad/kirana-alerts/kaveri-retail-demo")
    assert alerts.status_code == 200
    body = alerts.json()
    assert body["expiring_or_expired_count"] >= 2
    assert body["low_stock_count"] >= 2

    store = client.get("/api/v1/storefront/kaveri-retail-demo")
    assert store.status_code == 200
    s_body = store.json()
    assert s_body["shop_hours"] == "7 AM – 10 PM"
    assert s_body["shop_city"] == "Pune"
    assert s_body["expiring_count"] >= 2
    assert any(p["recommended_reorder_qty"] > 0 for p in s_body["products"])
