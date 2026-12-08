"""GET con User-Agent esplicito. Ogni risposta HTTP finisce in raw_payloads prima del parsing."""
import json
import urllib.error
import urllib.request
from urllib.parse import urlencode

from .. import db


class AdapterError(Exception):
    def __init__(self, message: str, http_status: int | None = None):
        super().__init__(message)
        self.http_status = http_status


def get_bytes(conn, adapter: str, url: str, params: dict | None, user_agent: str, timeout: int = 90) -> bytes:
    if params:
        url = f"{url}?{urlencode(params, safe=',')}"
    request = urllib.request.Request(url, headers={"User-Agent": user_agent})
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            status, body = response.status, response.read()
    except urllib.error.HTTPError as err:
        status, body = err.code, err.read()
    except (urllib.error.URLError, TimeoutError, OSError) as err:
        raise AdapterError(f"rete: {err}") from err
    db.save_raw(conn, adapter, status, body)
    if status != 200:
        raise AdapterError(f"HTTP {status}", status)
    return body


def get_json(conn, adapter: str, url: str, params: dict | None, user_agent: str, timeout: int = 90):
    body = get_bytes(conn, adapter, url, params, user_agent, timeout)
    try:
        return json.loads(body)
    except ValueError as err:
        raise AdapterError("risposta non JSON", 200) from err
