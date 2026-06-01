import { Router, type IRouter } from "express";
import crypto from "crypto";
import { z } from "zod/v4";
import {
  PlaceOrderBody,
  PlaceOrderResponse,
  GetOrderHistoryResponse,
  GetOrderHistoryResponseItem,
} from "@workspace/api-zod";

const router: IRouter = Router();

const TESTNET_BASE_URL = "https://testnet.binancefuture.com";
const RECV_WINDOW = 5000;

interface OrderRecord {
  id: string;
  placedAt: string;
  request: {
    symbol: string;
    side: string;
    orderType: string;
    quantity: string;
    price: string | null;
    stopPrice: string | null;
  };
  result: z.infer<typeof PlaceOrderResponse>;
}

const orderHistory: OrderRecord[] = [];

function signParams(params: Record<string, string | number>, secret: string): string {
  const queryString = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();
  return crypto.createHmac("sha256", secret).update(queryString).digest("hex");
}

async function binanceRequest(
  apiKey: string,
  apiSecret: string,
  params: Record<string, string | number>
): Promise<unknown> {
  const fullParams: Record<string, string | number> = {
    ...params,
    timestamp: Date.now(),
    recvWindow: RECV_WINDOW,
  };
  const signature = signParams(fullParams, apiSecret);
  fullParams.signature = signature;

  const body = new URLSearchParams(
    Object.entries(fullParams).map(([k, v]) => [k, String(v)])
  ).toString();

  const response = await fetch(`${TESTNET_BASE_URL}/fapi/v1/order`, {
    method: "POST",
    headers: {
      "X-MBX-APIKEY": apiKey,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    signal: AbortSignal.timeout(12000),
  });

  const data = await response.json() as Record<string, unknown>;

  if (!response.ok || (typeof data.code === "number" && data.code !== 200)) {
    const code = typeof data.code === "number" ? data.code : null;
    const msg = typeof data.msg === "string" ? data.msg : "Unknown Binance API error";
    throw Object.assign(new Error(msg), { binanceCode: code, status: response.status });
  }

  return data;
}

router.post("/trade/order", async (req, res) => {
  const parsed = PlaceOrderBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { symbol, side, orderType, quantity, price, stopPrice, apiKey, apiSecret } =
    parsed.data;

  const params: Record<string, string | number> = {
    symbol: symbol.trim().toUpperCase(),
    side: side.trim().toUpperCase(),
    quantity,
  };

  if (orderType === "MARKET") {
    params.type = "MARKET";
  } else if (orderType === "LIMIT") {
    if (!price) {
      res.status(400).json({ error: "price is required for LIMIT orders" });
      return;
    }
    params.type = "LIMIT";
    params.price = price;
    params.timeInForce = "GTC";
  } else if (orderType === "STOP_LIMIT") {
    if (!price || !stopPrice) {
      res.status(400).json({ error: "price and stopPrice are required for STOP_LIMIT orders" });
      return;
    }
    params.type = "STOP";
    params.price = price;
    params.stopPrice = stopPrice;
    params.timeInForce = "GTC";
  } else {
    res.status(400).json({ error: `Unknown order type: ${orderType}` });
    return;
  }

  try {
    const raw = await binanceRequest(apiKey, apiSecret, params) as Record<string, unknown>;

    const result = PlaceOrderResponse.parse({
      orderId: raw.orderId ?? null,
      symbol: raw.symbol ?? symbol,
      side: raw.side ?? side,
      type: raw.type ?? orderType,
      origQty: typeof raw.origQty === "string" ? raw.origQty : null,
      executedQty: typeof raw.executedQty === "string" ? raw.executedQty : null,
      avgPrice: typeof raw.avgPrice === "string" ? raw.avgPrice : null,
      price: typeof raw.price === "string" ? raw.price : null,
      stopPrice: typeof raw.stopPrice === "string" ? raw.stopPrice : null,
      status: typeof raw.status === "string" ? raw.status : "UNKNOWN",
      timeInForce: typeof raw.timeInForce === "string" ? raw.timeInForce : null,
      updateTime: typeof raw.updateTime === "number" ? raw.updateTime : null,
    });

    const record: OrderRecord = {
      id: crypto.randomUUID(),
      placedAt: new Date().toISOString(),
      request: {
        symbol: params.symbol as string,
        side,
        orderType,
        quantity,
        price: price ?? null,
        stopPrice: stopPrice ?? null,
      },
      result,
    };

    orderHistory.unshift(record);
    if (orderHistory.length > 50) orderHistory.pop();

    req.log.info({ orderId: result.orderId, status: result.status }, "Order placed");
    res.json(result);
  } catch (err: unknown) {
    const e = err as Error & { binanceCode?: number; status?: number };
    req.log.error({ err }, "Binance order failed");

    const httpStatus = e.status && e.status >= 400 && e.status < 600 ? e.status : 502;
    res.status(httpStatus).json({
      error: e.message ?? "Binance API error",
      code: e.binanceCode ?? null,
    });
  }
});

router.get("/trade/history", (_req, res) => {
  const parsed = GetOrderHistoryResponse.parse(
    orderHistory.map((r) =>
      GetOrderHistoryResponseItem.parse({
        id: r.id,
        placedAt: r.placedAt,
        request: r.request,
        result: r.result,
      })
    )
  );
  res.json(parsed);
});

export default router;
