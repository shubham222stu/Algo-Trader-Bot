#!/usr/bin/env python3
"""
Binance Futures Testnet Trading Bot — CLI entry point.
"""

import argparse
import json
import os
import sys

from dotenv import load_dotenv

from bot.client import BinanceFuturesClient, BinanceClientError
from bot.logging_config import setup_logger
from bot.orders import place_limit_order, place_market_order, place_stop_limit_order
from bot.validators import (
    ValidationError,
    validate_order_type,
    validate_price,
    validate_quantity,
    validate_side,
    validate_symbol,
)

load_dotenv()
logger = setup_logger("trading_bot.cli")

SEPARATOR = "─" * 56


def _print_section(title: str) -> None:
    print(f"\n{SEPARATOR}")
    print(f"  {title}")
    print(SEPARATOR)


def _print_order_summary(
    symbol: str,
    side: str,
    order_type: str,
    quantity: str,
    price: str = None,
    stop_price: str = None,
) -> None:
    _print_section("ORDER REQUEST SUMMARY")
    print(f"  Symbol     : {symbol}")
    print(f"  Side       : {side}")
    print(f"  Type       : {order_type}")
    print(f"  Quantity   : {quantity}")
    if price:
        print(f"  Price      : {price}")
    if stop_price:
        print(f"  Stop Price : {stop_price}")
    print(SEPARATOR)


def _print_order_response(result: dict) -> None:
    _print_section("ORDER RESPONSE")
    print(f"  Order ID       : {result.get('orderId')}")
    print(f"  Status         : {result.get('status')}")
    print(f"  Symbol         : {result.get('symbol')}")
    print(f"  Side           : {result.get('side')}")
    print(f"  Type           : {result.get('type')}")
    print(f"  Orig Qty       : {result.get('origQty')}")
    print(f"  Executed Qty   : {result.get('executedQty')}")
    if result.get("avgPrice") not in (None, "0", "0.00000"):
        print(f"  Avg Price      : {result.get('avgPrice')}")
    if result.get("price") not in (None, "0", "0.00000"):
        print(f"  Limit Price    : {result.get('price')}")
    if result.get("stopPrice") not in (None, "0", "0.00000"):
        print(f"  Stop Price     : {result.get('stopPrice')}")
    print(SEPARATOR)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="trading_bot",
        description="Binance Futures Testnet Trading Bot",
        formatter_class=argparse.RawTextHelpFormatter,
    )
    parser.add_argument(
        "--symbol",
        required=True,
        help="Trading pair symbol, e.g. BTCUSDT",
    )
    parser.add_argument(
        "--side",
        required=True,
        choices=["BUY", "SELL"],
        help="Order side: BUY or SELL",
    )
    parser.add_argument(
        "--type",
        dest="order_type",
        required=True,
        choices=["MARKET", "LIMIT", "STOP_LIMIT"],
        help=(
            "Order type:\n"
            "  MARKET     — execute immediately at market price\n"
            "  LIMIT      — execute at a specified price (requires --price)\n"
            "  STOP_LIMIT — trigger a limit order at stop price (requires --price and --stop-price)"
        ),
    )
    parser.add_argument(
        "--quantity",
        required=True,
        help="Order quantity (e.g. 0.001 for BTC)",
    )
    parser.add_argument(
        "--price",
        default=None,
        help="Limit price (required for LIMIT and STOP_LIMIT orders)",
    )
    parser.add_argument(
        "--stop-price",
        dest="stop_price",
        default=None,
        help="Stop trigger price (required for STOP_LIMIT orders)",
    )
    parser.add_argument(
        "--api-key",
        default=None,
        help="Binance API key (overrides BINANCE_API_KEY env var)",
    )
    parser.add_argument(
        "--api-secret",
        default=None,
        help="Binance API secret (overrides BINANCE_API_SECRET env var)",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        dest="json_output",
        help="Output the raw order response as JSON",
    )
    return parser


def validate_args(args: argparse.Namespace) -> tuple:
    symbol = validate_symbol(args.symbol)
    side = validate_side(args.side)
    order_type = validate_order_type(args.order_type)
    quantity = validate_quantity(args.quantity)

    price = None
    stop_price = None

    if order_type in ("LIMIT", "STOP_LIMIT"):
        if not args.price:
            raise ValidationError(f"--price is required for {order_type} orders.")
        price = validate_price(args.price, "price")

    if order_type == "STOP_LIMIT":
        if not args.stop_price:
            raise ValidationError("--stop-price is required for STOP_LIMIT orders.")
        stop_price = validate_price(args.stop_price, "stop-price")

    return symbol, side, order_type, quantity, price, stop_price


def main() -> None:
    parser = build_parser()
    args = parser.parse_args()

    api_key = args.api_key or os.getenv("BINANCE_API_KEY", "")
    api_secret = args.api_secret or os.getenv("BINANCE_API_SECRET", "")

    if not api_key or not api_secret:
        print(
            "\n[ERROR] Binance API credentials not found.\n"
            "  Set BINANCE_API_KEY and BINANCE_API_SECRET in a .env file,\n"
            "  or pass --api-key and --api-secret as arguments.\n"
        )
        logger.error("Missing API credentials. Aborting.")
        sys.exit(1)

    try:
        symbol, side, order_type, quantity, price, stop_price = validate_args(args)
    except ValidationError as exc:
        print(f"\n[VALIDATION ERROR] {exc}\n")
        logger.error("Validation failed: %s", exc)
        sys.exit(1)

    _print_order_summary(symbol, side, order_type, quantity, price, stop_price)

    client = BinanceFuturesClient(api_key=api_key, api_secret=api_secret)

    logger.info(
        "Connecting to Binance Futures Testnet | symbol=%s side=%s type=%s qty=%s",
        symbol,
        side,
        order_type,
        quantity,
    )

    try:
        if order_type == "MARKET":
            result = place_market_order(client, symbol, side, quantity)
        elif order_type == "LIMIT":
            result = place_limit_order(client, symbol, side, quantity, price)
        elif order_type == "STOP_LIMIT":
            result = place_stop_limit_order(client, symbol, side, quantity, price, stop_price)
    except BinanceClientError as exc:
        print(f"\n[API ERROR] {exc}\n")
        sys.exit(1)
    except Exception as exc:
        print(f"\n[UNEXPECTED ERROR] {exc}\n")
        logger.exception("Unexpected error during order placement.")
        sys.exit(1)

    if args.json_output:
        print(json.dumps(result, indent=2))
    else:
        _print_order_response(result)
        print(f"\n  ✓ Order placed successfully!\n")


if __name__ == "__main__":
    main()
