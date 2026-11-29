from app import create_app


def test_health_endpoint_returns_service_status(tmp_path):
    client = create_app(
        {"TESTING": True, "DATABASE": str(tmp_path / "health-test.sqlite")}
    ).test_client()

    response = client.get("/api/health")

    assert response.status_code == 200
    assert response.get_json() == {"service": "kadaikural-api", "status": "ok"}
