import json
import urllib.request

BASE = "http://127.0.0.1:8080"


def req(method: str, path: str, data=None, headers=None):
    body = None
    req_headers = dict(headers or {})
    if data is not None:
        body = json.dumps(data).encode("utf-8")
        req_headers["Content-Type"] = "application/json"
    request = urllib.request.Request(BASE + path, data=body, method=method, headers=req_headers)
    with urllib.request.urlopen(request, timeout=10) as response:
        return json.loads(response.read().decode("utf-8"))


def main() -> None:
    print("health:", req("GET", "/health"))

    created = req(
        "POST",
        "/v1/veille/sources",
        data={"url": "https://example.com/rss", "trust_score": 70, "enabled": True},
        headers={"x-api-key": "change-me"},
    )
    print("create_source:", created)

    print("list_sources:", req("GET", "/v1/veille/sources", headers={"x-api-key": "change-me"}))
    print("run_daily:", req("POST", "/v1/veille/run_daily", data={}))
    print("digest_latest:", req("GET", "/v1/veille/digest/latest"))
    print("search:", req("POST", "/v1/veille/search", data={"query": "update", "limit": 20}))


if __name__ == "__main__":
    main()
