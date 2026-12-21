"""Microsoft Graph, delegated read-only access for a localhost app."""

import os, time
from pathlib import Path
from uuid import UUID
import requests
import msal

GRAPH = "https://graph.microsoft.com/v1.0"
REDIRECT = "http://localhost:8000/microsoft/callback"


def config():
    file = Path(__file__).with_name("client-id.txt")
    cid = os.environ.get("MS_CLIENT_ID") or (
        file.read_text().strip()
        if file.exists()
        else "b605fa2e-c26a-4b8b-b383-df108d27c307"
    )
    tenant = os.environ.get("MS_TENANT_ID", "57081b5e-e66a-4993-8eaf-15b0b309293f")
    if tenant != "organizations":
        tenant = str(UUID(tenant))
    return msal.PublicClientApplication(
        str(UUID(cid)),
        authority="https://login.microsoftonline.com/" + tenant,
        timeout=15,
    )


def pages(token, path):
    url = GRAPH + path
    while url:
        if not url.startswith(GRAPH + "/"):
            raise ValueError("Unexpected pagination origin")
        for attempt in range(3):
            r = requests.get(
                url,
                headers={"Authorization": "Bearer " + token},
                timeout=20,
                allow_redirects=False,
            )
            if r.status_code != 429:
                break
            time.sleep(min(10, int(r.headers.get("Retry-After", 2))))
        r.raise_for_status()
        data = r.json()
        yield from data["value"]
        url = data.get("@odata.nextLink")
