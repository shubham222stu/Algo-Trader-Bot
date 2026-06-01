# Binance Futures Testnet Trading Bot

A lightweight Python CLI application that places orders on the Binance Futures Testnet (USDT-M). Features a clean layered architecture, structured logging, robust input validation, and support for Market, Limit, and Stop-Limit order types.

---

## Project Structure

```
trading_bot/
├── bot/
│   ├── __init__.py
│   ├── client.py          # Binance REST API client (signing, requests, error handling)
│   ├── orders.py          # Order placement logic (MARKET, LIMIT, STOP_LIMIT)
│   ├── validators.py      # CLI input validation
│   └── logging_config.py  # Logging setup (file + console handlers)
├── logs/                  # Auto-created; log files written here
├── cli.py                 # CLI entry point (argparse)
├── .env.example           # Template for API credentials
├── requirements.txt
└── README.md
```

---

## Setup

### 1. Get Testnet Credentials

1. Visit [https://testnet.binancefuture.com](https://testnet.binancefuture.com)
2. Log in with your GitHub account
3. Go to **API Management** and generate an API Key + Secret
4. Copy both values — you'll need them below

### 2. Clone / Download

```bash
git clone <your-repo-url>
cd trading_bot
```

### 3. Install Dependencies

```bash
pip install -r requirements.txt
```

### 4. Configure Credentials

```bash
cp .env.example .env
```

Edit `.env` and fill in your testnet credentials:

```env
BINANCE_API_KEY=your_testnet_api_key_here
BINANCE_API_SECRET=your_testnet_api_secret_here
```

Alternatively, pass credentials directly via `--api-key` and `--api-secret` flags.

---

## How to Run

### General Syntax

```
python cli.py --symbol SYMBOL --side BUY|SELL --type MARKET|LIMIT|STOP_LIMIT --quantity QTY [--price PRICE] [--stop-price STOP_PRICE]
```

### Market Order

```bash
python cli.py \
  --symbol BTCUSDT \
  --side BUY \
  --type MARKET \
  --quantity 0.001
```

### Limit Order

```bash
python cli.py \
  --symbol BTCUSDT \
  --side SELL \
  --type LIMIT \
  --quantity 0.001 \
  --price 95000
```

### Stop-Limit Order *(bonus)*

Places a limit order once the market reaches the stop price.

```bash
python cli.py \
  --symbol BTCUSDT \
  --side SELL \
  --type STOP_LIMIT \
  --quantity 0.001 \
  --stop-price 92000 \
  --price 91500
```

### JSON Output Mode

Add `--json` to get the raw API response as JSON (useful for scripting):

```bash
python cli.py --symbol ETHUSDT --side BUY --type MARKET --quantity 0.01 --json
```

### Inline Credentials (no .env)

```bash
python cli.py \
  --symbol BTCUSDT \
  --side BUY \
  --type MARKET \
  --quantity 0.001 \
  --api-key YOUR_KEY \
  --api-secret YOUR_SECRET
```

---

## Sample Output

```
────────────────────────────────────────────────────────
  ORDER REQUEST SUMMARY
────────────────────────────────────────────────────────
  Symbol     : BTCUSDT
  Side       : BUY
  Type       : MARKET
  Quantity   : 0.001
────────────────────────────────────────────────────────

────────────────────────────────────────────────────────
  ORDER RESPONSE
────────────────────────────────────────────────────────
  Order ID       : 3951823719
  Status         : FILLED
  Symbol         : BTCUSDT
  Side           : BUY
  Type           : MARKET
  Orig Qty       : 0.001
  Executed Qty   : 0.001
  Avg Price      : 97324.50
────────────────────────────────────────────────────────

  ✓ Order placed successfully!
```

---

## Logging

Logs are written to `logs/trading_bot_YYYYMMDD.log`. Each run appends to the daily log file.

Log levels:
- **DEBUG** (file only): Full request params and raw API responses
- **INFO** (file + console): Order summaries, success confirmations
- **ERROR** (file + console): Validation failures, API errors, network issues

---

## Error Handling

| Scenario | Behaviour |
|---|---|
| Missing/invalid symbol, side, or type | Validation error printed; exits with code 1 |
| Missing price for LIMIT/STOP_LIMIT | Validation error printed; exits with code 1 |
| API error (e.g. insufficient balance) | API error code and message printed; exits with code 1 |
| Network failure or timeout | Network error printed; exits with code 1 |
| Missing API credentials | Clear instructions printed; exits with code 1 |

---

## Assumptions

- All orders are placed on Binance Futures Testnet (USDT-M) only — **not the live exchange**.
- LIMIT and STOP_LIMIT orders use `timeInForce=GTC` (Good Till Cancelled) by default.
- Quantity precision must match the symbol's lot size rules on the testnet (e.g., BTCUSDT minimum is 0.001 BTC).
- Credentials are loaded from a `.env` file in the working directory, or passed as CLI flags.

---

## Dependencies

| Package | Purpose |
|---|---|
| `requests` | HTTP calls to the Binance REST API |
| `python-dotenv` | `.env` file support for credentials |

No third-party Binance library is used — all API calls are made directly via `requests` with HMAC SHA256 signing.
