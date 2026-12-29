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


def test_samvaad_status_and_honest_outbound_and_gmail_gates(client: TestClient) -> None:
    st = client.get("/api/v1/samvaad/status")
    assert st.status_code == 200
    assert st.json()["phone_number"] == "+917965865417"

    retail_token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()[
        "access_token"
    ]
    retail_headers = {"Authorization": f"Bearer {retail_token}"}

    # Demo workspace is honestly blocked from placing real phone calls or sending Gmail.
    call_demo = client.post(
        "/api/v1/samvaad/call-me",
        headers=retail_headers,
        json={"phone_number": "9876543210", "reminder_text": "Payment reminder"},
    )
    assert call_demo.status_code == 403

    gmail_demo = client.post(
        "/api/v1/integrations/gmail/send",
        headers=retail_headers,
        json={"to_email": "buyer@example.com", "subject": "Invoice", "body": "Hi"},
    )
    assert gmail_demo.status_code == 403

    # Registered real workspace hits honest 503 for missing SAMVAAD_API_KEY & 401 for missing token
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Real Tester",
            "email": "realtester@example.com",
            "password": "StrongPassword123!",
            "workspace_name": "Real Test Shop",
        },
    )
    assert reg.status_code == 201
    real_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    call_no_key = client.post(
        "/api/v1/samvaad/call-me",
        headers=real_headers,
        json={"phone_number": "9876543210", "reminder_text": "Pay supplier"},
    )
    assert call_no_key.status_code == 503
    assert call_no_key.json()["error"]["code"] == "samvaad_api_key_missing"

    gmail_no_tok = client.post(
        "/api/v1/integrations/gmail/send",
        headers=real_headers,
        json={"to_email": "buyer@example.com", "subject": "Hi", "body": "Testing"},
    )
    assert gmail_no_tok.status_code == 401
    assert gmail_no_tok.json()["error"]["code"] == "google_token_required"


def test_web_lookup_never_hijacks_google_calendar_or_reminders() -> None:
    from app.agents.web_lookup import detect_web_intent

    assert detect_web_intent("10 बजे की set कर दो calendar में show हो Google Calendar.") is False
    assert detect_web_intent("Remind me today at 5 PM to pay supplier on Google Calendar") is False
    assert detect_web_intent("Aaj ka payment reminder set kar do") is False
    assert detect_web_intent("Rohan ko mail kar do") is False
    assert detect_web_intent("Delhi mein weather kitna hai?") is True
    assert detect_web_intent("USD to INR rate today") is True


def test_voice_phone_call_intent_extracts_number_and_blocks_demo(client: TestClient) -> None:
    demo_tok = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    res = client.post(
        "/api/v1/studio/extract",
        headers={"Authorization": f"Bearer {demo_tok}"},
        json={
            "prompt": "क्या तुम मुझे अभी call कर सकते हो? मेरा number है 8864993050.",
            "language_code": "hi-IN",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "action"
    assert body["is_action"] is True
    assert body["contact_hint"] == "8864993050"
    assert "+917965865417" in body["spoken_confirmation"]


def test_email_draft_is_not_hijacked_by_gmail_tab_launcher(client: TestClient) -> None:
    demo_tok = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    res = client.post(
        "/api/v1/studio/extract",
        headers={"Authorization": f"Bearer {demo_tok}"},
        json={
            "prompt": "1 email draft करो Order ID 12345 delivered mark ho gaya but mila nahi",
            "language_code": "hi-IN",
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] != "open_app"
    assert body["task_type"] == "gmail_draft"
