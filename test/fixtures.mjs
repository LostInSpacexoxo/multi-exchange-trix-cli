import nock from "nock";

export const hour = 3600000;
export const end = Date.UTC(2026, 0, 10, 12);
const start = end - 200 * hour;

// Intercept transport only. Each SDK builds its own request and unwraps its response.
export function mockMarkets({
	asset = "BTC",
	coinbaseStatus = 200,
	coinbaseLast,
	omit = [],
	conflict = false,
	unconfirmed = false,
} = {}) {
	nock.disableNetConnect();
	const prices = Array.from({ length: 201 }, (_, i) => {
		const ms = start + i * hour;
		const close =
			i === 200 ? 1 : 10000 + 2 * i + Math.round(75 * Math.sin(i / 9));
		return { ms, sec: String(ms / 1000), close: String(close) };
	});
	const symbol = `${asset}USDT`;
	const reversed = prices.toReversed();
	const ohlc = reversed.map(({ ms, close }) => [
		String(ms),
		"1",
		"2",
		"3",
		close,
		"5",
		"6",
	]);
	nock("https://api.gateio.ws")
		.get("/api/v4/spot/candlesticks")
		.query({ currency_pair: `${asset}_USDT`, interval: "1h", limit: 201 })
		.reply(
			200,
			prices.map(({ ms, sec, close }) => [
				sec,
				"1",
				close,
				"3",
				"4",
				"5",
				"6",
				String(ms < end),
			]),
		);
	nock("https://api.kucoin.com")
		.get("/api/v1/market/candles")
		.query({
			symbol: `${asset}-USDT`,
			type: "1hour",
			startAt: start / 1000,
			endAt: end / 1000 - 1,
		})
		.reply(200, {
			code: "200000",
			data: reversed.map(({ sec, close }) => [
				sec,
				"1",
				close,
				"3",
				"4",
				"5",
				"6",
			]),
		});
	const candles = reversed
		.filter(({ ms }) => !omit.includes((end - ms) / hour))
		.map(({ sec, close }) => ({
			start: sec,
			close,
			open: "1",
			high: "2",
			low: "3",
			volume: "4",
		}));
	if (coinbaseLast !== undefined) candles[1].close = String(coinbaseLast);
	candles.push(conflict ? { ...candles[2], close: "123" } : candles[2]);
	nock("https://api.coinbase.com")
		.get(`/api/v3/brokerage/market/products/${asset}-USD/candles`)
		.query({
			start: start / 1000,
			end: end / 1000 - 1,
			granularity: "ONE_HOUR",
			limit: 200,
		})
		.reply(coinbaseStatus, { candles });
	const hl = nock("https://api.hyperliquid.xyz");
	hl.post("/info", { type: "allPerpMetas" }).reply(200, [
		{ universe: [{ name: asset, szDecimals: 5 }] },
	]);
	hl.post("/info", { type: "spotMeta" }).reply(200, {
		universe: [],
		tokens: [],
	});
	hl.post("/info", { type: "perpDexs" }).reply(200, [null]);
	hl.post("/info", {
		type: "candleSnapshot",
		req: { coin: asset, startTime: start, endTime: end - 1, interval: "1h" },
	}).reply(
		200,
		prices.map(({ ms, close }) => ({ t: ms, T: ms + hour - 1, c: close })),
	);
	nock("https://api.kraken.com")
		.get("/0/public/OHLC")
		.query({
			pair: asset === "BTC" ? "XBTUSD" : "ETHUSD",
			interval: 60,
			since: start / 1000,
		})
		.reply(200, {
			error: [],
			result: {
				last: end / 1000,
				[asset === "BTC" ? "XXBTZUSD" : "XETHZUSD"]: prices.map(
					({ ms, close }) => [ms / 1000, "1", "2", "3", close, "5", "6", 7],
				),
			},
		});
	nock("https://api-aws.huobi.pro")
		.get("/market/history/kline")
		.query({ symbol: symbol.toLowerCase(), period: "60min", size: 201 })
		.reply(200, {
			status: "ok",
			data: reversed.map(({ ms, close }) => ({
				id: ms / 1000,
				close: Number(close),
			})),
		});
	nock("https://api.binance.com")
		.get("/api/v3/klines")
		.query({ symbol, interval: "1h", limit: 201 })
		.reply(
			200,
			prices.map(({ ms, close }) => [
				ms,
				"1",
				"2",
				"3",
				close,
				"5",
				ms + hour - 1,
				"7",
				8,
				"9",
				"10",
				"0",
			]),
		);
	nock("https://api.bybit.com")
		.get("/v5/market/kline")
		.query({ category: "spot", symbol, interval: "60", limit: 201 })
		.reply(200, {
			retCode: 0,
			retMsg: "OK",
			result: { category: "spot", symbol, list: ohlc },
		});
	nock("https://www.okx.com")
		.get("/api/v5/market/candles")
		.query({ instId: `${asset}-USDT`, bar: "1H", limit: 201 })
		.reply(200, {
			code: "0",
			msg: "",
			data: ohlc.map((row) => [
				...row,
				"7",
				Number(row[0]) < end - (unconfirmed ? hour : 0) ? "1" : "0",
			]),
		});
	nock("https://api.bitget.com")
		.get("/api/v3/market/candles")
		.query({ category: "SPOT", symbol, interval: "1H", limit: 201 })
		.reply(200, { code: "00000", msg: "success", data: ohlc });
}
