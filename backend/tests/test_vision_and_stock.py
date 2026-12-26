"""Tests for voice stock updates and Sarvam gemma4 product packet photo scanning."""

from __future__ import annotations

import json
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.core.config import Settings


def _auth(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_samvaad_voice_stock_add_subtract_set(client: TestClient) -> None:
    add = client.post(
        "/api/v1/samvaad/tools/update-stock",
        json={
            "workspace_slug": "kaveri-retail-demo",
            "product_query": "KVR-LED-12W",
            "quantity": 10,
            "mode": "add",
            "expiry_date": "2027-06-30",
        },
    )
    assert add.status_code == 200
    assert add.json()["ok"] is True
    assert add.json()["new_qty"] == add.json()["old_qty"] + 10

    sub = client.post(
        "/api/v1/samvaad/tools/update-stock",
        json={
            "workspace_slug": "kaveri-retail-demo",
            "product_query": "KVR-LED-12W",
            "quantity": 5,
            "mode": "subtract",
        },
    )
    assert sub.status_code == 200
    assert sub.json()["new_qty"] == add.json()["new_qty"] - 5

    missing = client.post(
        "/api/v1/samvaad/tools/update-stock",
        json={
            "workspace_slug": "kaveri-retail-demo",
            "product_query": "NO-SUCH-ITEM-999",
            "quantity": 5,
            "mode": "add",
        },
    )
    assert missing.status_code == 200
    assert missing.json()["ok"] is False


def test_scan_product_photo_calls_gemma4_with_base64_data_uri(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]

    bad = client.post(
        "/api/v1/inventory/scan-product",
        files={"file": ("doc.pdf", b"%PDF", "application/pdf")},
        headers=_auth(token),
    )
    assert bad.status_code == 400

    fake_json = json.dumps(
        {
            "name": "Amul Taaza Toned Milk 500ml",
            "brand": "Amul",
            "category": "Dairy",
            "mrp_inr": 28,
            "unit": "packs",
            "mfg_date": "2026-12-24",
            "expiry_date": "2026-12-29",
            "batch_no": "B-2412",
            "confidence_note": "All printed fields clearly visible.",
        }
    )

    with (
        patch(
            "app.api.v1.inventory.get_settings",
            return_value=Settings(sarvam_api_key="test-fake-key-do-not-log"),
        ),
        patch(
            "app.api.v1.inventory.SarvamLLMAdapter.chat_completions",
            return_value={"choices": [{"message": {"content": fake_json}}]},
        ) as mock_call,
    ):
        res = client.post(
            "/api/v1/inventory/scan-product",
            files={"file": ("milk.jpg", b"\xff\xd8\xff\xe0fakejpeg", "image/jpeg")},
            headers=_auth(token),
        )

    assert res.status_code == 200
    body = res.json()
    assert body["model"] == "gemma4"
    assert body["name"] == "Amul Taaza Toned Milk 500ml"
    assert body["mrp_inr"] == 28.0
    assert body["mfg_date"] == "2026-12-24"
    assert body["expiry_date"] == "2026-12-29"
    assert body["batch_no"] == "B-2412"
    assert body["requires_human_review"] is True

    call_kwargs = mock_call.call_args.kwargs
    assert call_kwargs["model"] == "gemma4"
    content_parts = call_kwargs["messages"][0]["content"]
    assert content_parts[1]["type"] == "image_url"
    assert content_parts[1]["image_url"]["url"].startswith("data:image/jpeg;base64,")
