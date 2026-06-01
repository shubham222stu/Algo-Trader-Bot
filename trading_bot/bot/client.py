import hashlib
import hmac
import time
import urllib.parse
from typing import Any, Dict, Optional

import requests

from .logging_config import setup_logger

logger = setup_logger("trading_bot.client")

BASE_URL = "https://testnet.binancefuture.com"
RECV_WINDOW = 5000


class BinanceClientError(Exception):
    def __init__(self, message: str, code: Optional[int] = None):
        self.code = code
        super().__init__(message)


class BinanceFuturesClient:
    def __init__(self, api_key: str, api_secret: str, base_url: str = BASE_URL):
        self.api_key = api_key
        self.api_secret = api_secret
        self.base_url = base_url.rstrip("/")
        self.session = requests.Session()
        self.session.headers.update(
            {
                "X-MBX-APIKEY": self.api_key,
                "Content-Type": "application/x-www-form-urlencoded",
            }
        )

    def _sign(self, params: Dict[str, Any]) -> Dict[str, Any]:
        params["timestamp"] = int(time.time() * 1000)
        params["recvWindow"] = RECV_WINDOW
        query_string = urllib.parse.urlencode(params)
        signature = hmac.new(
            self.api_secret.encode("utf-8"),
            query_string.encode("utf-8"),
            hashlib.sha256,
        ).hexdigest()
        params["signature"] = signature
        return params

    def _request(
        self,
        method: str,
        endpoint: str,
        params: Optional[Dict[str, Any]] = None,
        signed: bool = False,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}{endpoint}"
        params = params or {}

        if signed:
            params = self._sign(params)

        logger.debug("REQUEST  %s %s | params: %s", method.upper(), url, params)

        try:
            if method.upper() == "GET":
                response = self.session.get(url, params=params, timeout=10)
            elif method.upper() == "POST":
                response = self.session.post(url, data=params, timeout=10)
            elif method.upper() == "DELETE":
                response = self.session.delete(url, params=params, timeout=10)
            else:
                raise ValueError(f"Unsupported HTTP method: {method}")

            logger.debug(
                "RESPONSE %s %s | status: %s | body: %s",
                method.upper(),
                url,
                response.status_code,
                response.text[:500],
            )

            data = response.json()
        except requests.exceptions.ConnectionError as exc:
            logger.error("Network error connecting to %s: %s", url, exc)
            raise BinanceClientError(f"Network error: {exc}") from exc
        except requests.exceptions.Timeout as exc:
            logger.error("Request timed out for %s", url)
            raise BinanceClientError("Request timed out.") from exc
        except ValueError as exc:
            logger.error("Failed to parse JSON response from %s: %s", url, exc)
            raise BinanceClientError("Invalid JSON response from API.") from exc

        if isinstance(data, dict) and "code" in data and data["code"] != 200:
            code = data.get("code")
            msg = data.get("msg", "Unknown API error")
            logger.error("API error | code: %s | msg: %s", code, msg)
            raise BinanceClientError(f"API error {code}: {msg}", code=code)

        return data

    def new_order(self, **params: Any) -> Dict[str, Any]:
        return self._request("POST", "/fapi/v1/order", params=params, signed=True)

    def get_exchange_info(self) -> Dict[str, Any]:
        return self._request("GET", "/fapi/v1/exchangeInfo")

    def ping(self) -> bool:
        try:
            self._request("GET", "/fapi/v1/ping")
            return True
        except BinanceClientError:
            return False
