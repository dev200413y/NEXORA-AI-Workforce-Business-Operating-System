"""Phase 1 quality gate tests: health, auth, tenant isolation, RBAC, CRUD, adapters."""

from __future__ import annotations

from fastapi.testclient import TestClient


def _auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint_reports_honest_state(client: TestClient) -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert "X-Request-ID" in res.headers
    body = res.json()
    assert body["status"] == "ok"
    assert body["database"]["connected"] is True
    assert body["database"]["dialect"] == "sqlite"
    assert body["database"]["is_sqlite_fallback"] is True
    assert body["integrations_configured"]["sarvam"] is False


def test_unauthenticated_requests_rejected(client: TestClient) -> None:
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/overview/summary").status_code == 401
    assert client.get("/api/v1/inventory/products").status_code == 401
    assert client.get("/api/v1/approvals").status_code == 401


def test_demo_login_and_me(client: TestClient) -> None:
    res = client.post("/api/v1/auth/demo", json={"account": "retail"})
    assert res.status_code == 200
    data = res.json()
    assert data["active_workspace"]["workspace_name"] == "Kaveri Retail Co."
    assert data["active_workspace"]["is_demo"] is True

    me_res = client.get("/api/v1/auth/me", headers=_auth_header(data["access_token"]))
    assert me_res.status_code == 200
    assert me_res.json()["user"]["email"] == "owner@kaveri-retail.demo"


def test_cross_tenant_isolation_enforced(client: TestClient) -> None:
    retail_token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()[
        "access_token"
    ]
    creator_token = client.post("/api/v1/auth/demo", json={"account": "creator"}).json()[
        "access_token"
    ]

    retail_products = client.get(
        "/api/v1/inventory/products", headers=_auth_header(retail_token)
    ).json()["items"]
    creator_products = client.get(
        "/api/v1/inventory/products", headers=_auth_header(creator_token)
    ).json()["items"]

    assert any(p["sku"] == "KVR-LED-12W" for p in retail_products)
    assert all(p["sku"] != "KVR-LED-12W" for p in creator_products)

    retail_product_id = retail_products[0]["id"]
    retail_ws_id = client.get("/api/v1/auth/me", headers=_auth_header(retail_token)).json()[
        "active_workspace"
    ]["workspace_id"]

    # Even if attacker passes tenant_id/workspace_id query params or headers, access is denied.
    res_get = client.get(
        f"/api/v1/inventory/products/{retail_product_id}?workspace_id={retail_ws_id}",
        headers={**_auth_header(creator_token), "X-Tenant-ID": retail_ws_id},
    )
    assert res_get.status_code == 404

    res_patch = client.patch(
        f"/api/v1/inventory/products/{retail_product_id}",
        json={"stock_qty": 9999},
        headers=_auth_header(creator_token),
    )
    assert res_patch.status_code == 404

    # Creator cannot switch into Retail workspace without DB membership.
    res_switch = client.post(
        "/api/v1/auth/switch-workspace",
        json={"workspace_id": retail_ws_id},
        headers=_auth_header(creator_token),
    )
    assert res_switch.status_code == 403

    # Creator cannot approve Retail's pending Tier 3 approval.
    retail_approvals = client.get("/api/v1/approvals", headers=_auth_header(retail_token)).json()[
        "items"
    ]
    assert len(retail_approvals) >= 1
    res_approve_cross = client.post(
        f"/api/v1/approvals/{retail_approvals[0]['id']}/approve",
        json={"note": "unauthorized"},
        headers=_auth_header(creator_token),
    )
    assert res_approve_cross.status_code == 404


def test_register_inventory_crud_and_duplicate_sku(client: TestClient) -> None:
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "founder@isolated-test.example",
            "full_name": "Test Founder",
            "password": "strong-password-123",
            "workspace_name": "Isolated Test Org",
            "workspace_type": "business",
        },
    )
    assert reg.status_code == 201
    token = reg.json()["access_token"]

    created = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": "tst-001",
            "name": "Test Sensor Kit",
            "category": "Hardware",
            "unit_price_inr": 1500,
            "stock_qty": 5,
            "reorder_level": 10,
        },
        headers=_auth_header(token),
    )
    assert created.status_code == 201
    assert created.json()["sku"] == "TST-001"
    product_id = created.json()["id"]

    dup = client.post(
        "/api/v1/inventory/products",
        json={
            "sku": "TST-001",
            "name": "Duplicate SKU",
            "unit_price_inr": 100,
            "stock_qty": 1,
        },
        headers=_auth_header(token),
    )
    assert dup.status_code == 409

    updated = client.patch(
        f"/api/v1/inventory/products/{product_id}",
        json={"stock_qty": 25},
        headers=_auth_header(token),
    )
    assert updated.status_code == 200
    assert updated.json()["stock_qty"] == 25

    lead_res = client.post(
        "/api/v1/crm/leads",
        json={"title": "Inbound hardware enquiry", "value_inr": 45000},
        headers=_auth_header(token),
    )
    assert lead_res.status_code == 201

    activities = client.get("/api/v1/crm/activities", headers=_auth_header(token)).json()["items"]
    assert len(activities) == 1


def test_integrations_never_fake_live_status(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    res = client.get("/api/v1/integrations", headers=_auth_header(token))
    assert res.status_code == 200
    providers = {item["provider"]: item for item in res.json()}
    assert providers["sarvam_llm"]["status"] == "not_configured"
    assert providers["sarvam_stt"]["meta"]["model"] == "saaras:v4"
    assert providers["sarvam_tts"]["meta"]["model"] == "bulbul:v4-flash"
    assert providers["google_gmail"]["status"] == "not_configured"
    assert providers["telephony"]["status"] == "not_configured"
    assert all(item["status"] != "live" for item in res.json())


def test_approval_decision_records_ledger_and_prevents_double_decision(client: TestClient) -> None:
    token = client.post("/api/v1/auth/demo", json={"account": "retail"}).json()["access_token"]
    approvals = client.get(
        "/api/v1/approvals?status=awaiting_approval", headers=_auth_header(token)
    ).json()["items"]
    target_id = approvals[0]["id"]

    decided = client.post(
        f"/api/v1/approvals/{target_id}/reject",
        json={"note": "Hold until Q1 pricing confirmed"},
        headers=_auth_header(token),
    )
    assert decided.status_code == 200
    assert decided.json()["status"] == "rejected"

    second = client.post(
        f"/api/v1/approvals/{target_id}/approve",
        json={"note": "Try again"},
        headers=_auth_header(token),
    )
    assert second.status_code == 409

    ledger = client.get("/api/v1/ledger", headers=_auth_header(token)).json()["items"]
    assert any(
        entry["action"] == "approval.rejected"
        and entry["result_payload_json"].get("external_executed") is False
        for entry in ledger
    )
