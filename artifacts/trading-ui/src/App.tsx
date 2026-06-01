import { useState, useEffect } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Router as WouterRouter, Switch, Route } from "wouter";

const queryClient = new QueryClient();

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

type Side = "BUY" | "SELL";
type OrderType = "MARKET" | "LIMIT" | "STOP_LIMIT";

interface OrderResult {
  orderId: number | null;
  symbol: string;
  side: string;
  type: string;
  origQty: string | null;
  executedQty: string | null;
  avgPrice: string | null;
  price: string | null;
  stopPrice: string | null;
  status: string;
  timeInForce: string | null;
  updateTime: number | null;
}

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
  result: OrderResult;
}

interface ApiError {
  error: string;
  code?: number | null;
}

async function placeOrder(payload: {
  symbol: string;
  side: Side;
  orderType: OrderType;
  quantity: string;
  price?: string | null;
  stopPrice?: string | null;
  apiKey: string;
  apiSecret: string;
}): Promise<OrderResult> {
  const res = await fetch(`${BASE}/api/trade/order`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...payload }),
  });
  const data = await res.json() as OrderResult | ApiError;
  if (!res.ok) throw new Error((data as ApiError).error ?? "Unknown error");
  return data as OrderResult;
}

async function fetchHistory(): Promise<OrderRecord[]> {
  const res = await fetch(`${BASE}/api/trade/history`);
  return res.json() as Promise<OrderRecord[]>;
}

const STATUS_COLORS: Record<string, string> = {
  FILLED: "text-green-500",
  NEW: "text-blue-400",
  PARTIALLY_FILLED: "text-yellow-400",
  CANCELED: "text-gray-400",
  REJECTED: "text-red-400",
  EXPIRED: "text-gray-400",
};

function Badge({ status }: { status: string }) {
  const color = STATUS_COLORS[status] ?? "text-gray-400";
  return (
    <span className={`font-mono text-xs font-semibold ${color} bg-black/10 dark:bg-white/10 px-2 py-0.5 rounded-full`}>
      {status}
    </span>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="block text-xs font-semibold text-muted-foreground mb-1 uppercase tracking-wide">{children}</label>;
}

function Input({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full rounded-lg border border-border bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 ${className}`}
      {...props}
    />
  );
}

function Select({ className = "", children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { children: React.ReactNode }) {
  return (
    <select
      className={`w-full rounded-lg border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

function CredentialsPanel({
  apiKey, apiSecret, onChange,
}: {
  apiKey: string;
  apiSecret: string;
  onChange: (key: string, secret: string) => void;
}) {
  const [key, setKey] = useState(apiKey);
  const [secret, setSecret] = useState(apiSecret);
  const [visible, setVisible] = useState(false);

  const save = () => {
    onChange(key.trim(), secret.trim());
    localStorage.setItem("binance_api_key", key.trim());
    localStorage.setItem("binance_api_secret", secret.trim());
  };

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <div className="h-2 w-2 rounded-full bg-yellow-400" />
        <h2 className="text-sm font-semibold">Testnet Credentials</h2>
        <span className="ml-auto text-xs text-muted-foreground">testnet.binancefuture.com</span>
      </div>
      <div className="grid gap-3">
        <div>
          <Label>API Key</Label>
          <Input
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste your testnet API key"
          />
        </div>
        <div>
          <Label>API Secret</Label>
          <div className="relative">
            <Input
              type={visible ? "text" : "password"}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="Paste your testnet API secret"
              className="pr-16"
            />
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground hover:text-foreground"
            >
              {visible ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        <button
          onClick={save}
          className="w-full rounded-lg bg-primary text-primary-foreground py-2 text-sm font-semibold hover:opacity-90 transition-opacity"
        >
          Save Credentials
        </button>
      </div>
    </div>
  );
}

function OrderForm({ apiKey, apiSecret }: { apiKey: string; apiSecret: string }) {
  const qc = useQueryClient();
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [side, setSide] = useState<Side>("BUY");
  const [orderType, setOrderType] = useState<OrderType>("MARKET");
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [stopPrice, setStopPrice] = useState("");
  const [lastResult, setLastResult] = useState<OrderResult | null>(null);
  const [lastError, setLastError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: placeOrder,
    onSuccess: (data) => {
      setLastResult(data);
      setLastError(null);
      qc.invalidateQueries({ queryKey: ["history"] });
    },
    onError: (err: Error) => {
      setLastError(err.message);
      setLastResult(null);
    },
  });

  const hasCredentials = apiKey && apiSecret;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasCredentials) return;
    setLastError(null);
    setLastResult(null);
    mutation.mutate({
      symbol: symbol.trim().toUpperCase(),
      side,
      orderType,
      quantity,
      price: price || null,
      stopPrice: stopPrice || null,
      apiKey,
      apiSecret,
    });
  };

  const needsPrice = orderType === "LIMIT" || orderType === "STOP_LIMIT";
  const needsStopPrice = orderType === "STOP_LIMIT";

  const SYMBOLS = ["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT"];

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <div className="h-2 w-2 rounded-full bg-primary" />
        <h2 className="text-sm font-semibold">Place Order</h2>
        <span className="ml-auto text-xs text-muted-foreground">USDT-M Futures</span>
      </div>

      {!hasCredentials && (
        <div className="mb-4 rounded-lg bg-yellow-500/10 border border-yellow-500/30 px-3 py-2 text-xs text-yellow-600 dark:text-yellow-400">
          Enter your testnet API credentials above to place orders.
        </div>
      )}

      <form onSubmit={submit} className="grid gap-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Symbol</Label>
            <Select value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {SYMBOLS.map((s) => <option key={s}>{s}</option>)}
            </Select>
          </div>
          <div>
            <Label>Order Type</Label>
            <Select value={orderType} onChange={(e) => setOrderType(e.target.value as OrderType)}>
              <option value="MARKET">Market</option>
              <option value="LIMIT">Limit</option>
              <option value="STOP_LIMIT">Stop-Limit</option>
            </Select>
          </div>
        </div>

        <div>
          <Label>Side</Label>
          <div className="grid grid-cols-2 gap-2">
            {(["BUY", "SELL"] as Side[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={`rounded-lg py-2 text-sm font-bold transition-colors ${
                  side === s
                    ? s === "BUY"
                      ? "bg-green-500 text-white"
                      : "bg-red-500 text-white"
                    : "bg-muted text-muted-foreground hover:bg-accent"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label>Quantity</Label>
          <Input
            type="number"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="e.g. 0.001"
            step="any"
            min="0"
            required
          />
        </div>

        {needsPrice && (
          <div>
            <Label>Limit Price (USDT)</Label>
            <Input
              type="number"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="e.g. 95000"
              step="any"
              min="0"
              required={needsPrice}
            />
          </div>
        )}

        {needsStopPrice && (
          <div>
            <Label>Stop Price (USDT)</Label>
            <Input
              type="number"
              value={stopPrice}
              onChange={(e) => setStopPrice(e.target.value)}
              placeholder="e.g. 96000"
              step="any"
              min="0"
              required={needsStopPrice}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending || !hasCredentials}
          className={`w-full rounded-lg py-2.5 text-sm font-bold transition-all ${
            side === "BUY"
              ? "bg-green-500 hover:bg-green-600 text-white"
              : "bg-red-500 hover:bg-red-600 text-white"
          } disabled:opacity-50 disabled:cursor-not-allowed`}
        >
          {mutation.isPending ? "Placing order…" : `${side} ${symbol}`}
        </button>
      </form>

      {lastError && (
        <div className="mt-4 rounded-lg bg-destructive/10 border border-destructive/30 px-4 py-3">
          <p className="text-xs font-semibold text-destructive mb-1">Order Failed</p>
          <p className="text-xs text-destructive/80">{lastError}</p>
        </div>
      )}

      {lastResult && (
        <div className="mt-4 rounded-lg bg-green-500/10 border border-green-500/30 px-4 py-3 space-y-1.5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-green-600 dark:text-green-400">Order Placed ✓</p>
            <Badge status={lastResult.status} />
          </div>
          {[
            ["Order ID", lastResult.orderId],
            ["Symbol", lastResult.symbol],
            ["Side / Type", `${lastResult.side} ${lastResult.type}`],
            ["Qty / Executed", `${lastResult.origQty} / ${lastResult.executedQty}`],
            lastResult.avgPrice && parseFloat(lastResult.avgPrice) > 0
              ? ["Avg Price", `$${parseFloat(lastResult.avgPrice).toLocaleString()}`]
              : null,
            lastResult.price && parseFloat(lastResult.price) > 0
              ? ["Limit Price", `$${parseFloat(lastResult.price).toLocaleString()}`]
              : null,
          ].filter(Boolean).map(([k, v]) => (
            <div key={String(k)} className="flex justify-between text-xs">
              <span className="text-muted-foreground">{k}</span>
              <span className="font-mono font-medium">{String(v)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function OrderHistory() {
  const { data: history = [], isLoading } = useQuery({
    queryKey: ["history"],
    queryFn: fetchHistory,
    refetchInterval: 5000,
  });

  return (
    <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <div className="h-2 w-2 rounded-full bg-chart-3" />
        <h2 className="text-sm font-semibold">Order History</h2>
        <span className="ml-auto text-xs text-muted-foreground">This session</span>
      </div>

      {isLoading && (
        <p className="text-xs text-muted-foreground text-center py-4">Loading…</p>
      )}

      {!isLoading && history.length === 0 && (
        <div className="text-center py-8">
          <p className="text-2xl mb-2">📋</p>
          <p className="text-sm text-muted-foreground">No orders yet this session.</p>
          <p className="text-xs text-muted-foreground mt-1">Place your first order to see it here.</p>
        </div>
      )}

      <div className="space-y-3">
        {history.map((order) => {
          const isBuy = order.request.side === "BUY";
          return (
            <div
              key={order.id}
              className="rounded-lg border border-border bg-background p-3 hover:bg-accent/30 transition-colors"
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${isBuy ? "bg-green-500/20 text-green-600 dark:text-green-400" : "bg-red-500/20 text-red-500"}`}>
                    {order.request.side}
                  </span>
                  <span className="text-sm font-semibold">{order.request.symbol}</span>
                  <span className="text-xs text-muted-foreground">{order.request.orderType}</span>
                </div>
                <Badge status={order.result.status} />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div>
                  <span className="text-muted-foreground block">Qty</span>
                  <span className="font-mono">{order.request.quantity}</span>
                </div>
                {order.result.avgPrice && parseFloat(order.result.avgPrice) > 0 && (
                  <div>
                    <span className="text-muted-foreground block">Avg Price</span>
                    <span className="font-mono">${parseFloat(order.result.avgPrice).toLocaleString()}</span>
                  </div>
                )}
                {order.result.price && parseFloat(order.result.price) > 0 && (
                  <div>
                    <span className="text-muted-foreground block">Limit</span>
                    <span className="font-mono">${parseFloat(order.result.price).toLocaleString()}</span>
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground block">Order ID</span>
                  <span className="font-mono">{order.result.orderId ?? "—"}</span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5">
                {new Date(order.placedAt).toLocaleString()}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TradingApp() {
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("binance_api_key") ?? "");
  const [apiSecret, setApiSecret] = useState(() => localStorage.getItem("binance_api_secret") ?? "");

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-card/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-14 flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">⚡</span>
            <span className="font-bold text-base">Trading Bot</span>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 font-medium border border-yellow-500/30">
            Testnet
          </span>
          <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
            <div className={`h-1.5 w-1.5 rounded-full ${apiKey && apiSecret ? "bg-green-500" : "bg-red-400"}`} />
            {apiKey && apiSecret ? "Credentials saved" : "No credentials"}
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-6 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5 order-2 lg:order-1">
          <OrderHistory />
        </div>
        <div className="space-y-5 order-1 lg:order-2">
          <CredentialsPanel
            apiKey={apiKey}
            apiSecret={apiSecret}
            onChange={(k, s) => { setApiKey(k); setApiSecret(s); }}
          />
          <OrderForm apiKey={apiKey} apiSecret={apiSecret} />
        </div>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WouterRouter base={BASE}>
        <Switch>
          <Route path="/" component={TradingApp} />
          <Route>
            <div className="min-h-screen flex items-center justify-center">
              <p className="text-muted-foreground">Page not found</p>
            </div>
          </Route>
        </Switch>
      </WouterRouter>
    </QueryClientProvider>
  );
}
