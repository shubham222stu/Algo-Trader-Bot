from typing import Any, Dict

from .client import BinanceFuturesClient, BinanceClientError
from .logging_config import setup_logger

logger = setup_logger("trading_bot.orders")


def _format_response(data: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "orderId": data.get("orderId"),
        "symbol": data.get("symbol"),
        "side": data.get("side"),
        "type": data.get("type"),
        "origQty": data.get("origQty"),
        "executedQty": data.get("executedQty"),
        "avgPrice": data.get("avgPrice"),
        "price": data.get("price"),
        "stopPrice": data.get("stopPrice"),
        "status": data.get("status"),
        "timeInForce": data.get("timeInForce"),
        "updateTime": data.get("updateTime"),
    }


def place_market_order(
    client: BinanceFuturesClient,
    symbol: str,
    side: str,
    quantity: str,
) -> Dict[str, Any]:
    params = {
        "symbol": symbol,
        "side": side,
        "type": "MARKET",
        "quantity": quantity,
    }
    logger.info(
        "Placing MARKET order | symbol=%s | side=%s | quantity=%s",
        symbol,
        side,
        quantity,
    )
    try:
        raw = client.new_order(**params)
        result = _format_response(raw)
        logger.info("MARKET order placed successfully | orderId=%s | status=%s", result["orderId"], result["status"])
        return result
    except BinanceClientError as exc:
        logger.error("Failed to place MARKET order: %s", exc)
        raise


def place_limit_order(
    client: BinanceFuturesClient,
    symbol: str,
    side: str,
    quantity: str,
    price: str,
) -> Dict[str, Any]:
    params = {
        "symbol": symbol,
        "side": side,
        "type": "LIMIT",
        "quantity": quantity,
        "price": price,
        "timeInForce": "GTC",
    }
    logger.info(
        "Placing LIMIT order | symbol=%s | side=%s | quantity=%s | price=%s",
        symbol,
        side,
        quantity,
        price,
    )
    try:
        raw = client.new_order(**params)
        result = _format_response(raw)
        logger.info("LIMIT order placed successfully | orderId=%s | status=%s", result["orderId"], result["status"])
        return result
    except BinanceClientError as exc:
        logger.error("Failed to place LIMIT order: %s", exc)
        raise


def place_stop_limit_order(
    client: BinanceFuturesClient,
    symbol: str,
    side: str,
    quantity: str,
    price: str,
    stop_price: str,
) -> Dict[str, Any]:
    params = {
        "symbol": symbol,
        "side": side,
        "type": "STOP",
        "quantity": quantity,
        "price": price,
        "stopPrice": stop_price,
        "timeInForce": "GTC",
    }
    logger.info(
        "Placing STOP_LIMIT order | symbol=%s | side=%s | quantity=%s | price=%s | stopPrice=%s",
        symbol,
        side,
        quantity,
        price,
        stop_price,
    )
    try:
        raw = client.new_order(**params)
        result = _format_response(raw)
        logger.info(
            "STOP_LIMIT order placed successfully | orderId=%s | status=%s",
            result["orderId"],
            result["status"],
        )
        return result
    except BinanceClientError as exc:
        logger.error("Failed to place STOP_LIMIT order: %s", exc)
        raise
