import { SpotClient as Htx } from "@siebly/htx-api";
import { RestClient as Hyperliquid } from "@siebly/hyperliquid-api";
import { SpotClient as Kraken } from "@siebly/kraken-api";
import { MainClient as Binance } from "binance";
import { RestClientV3 as Bitget } from "bitget-api";
import { RestClientV5 as Bybit } from "bybit-api";
import { CBAdvancedTradeClient as Coinbase } from "coinbase-api";
import { RestClient as Gate } from "gateio-api";
import { SpotClient as Kucoin } from "kucoin-api";
import { RestClient as Okx } from "okx-api";

export const HOUR = 3600000;
export const HISTORY = 200;
export type Asset = "BTC" | "ETH";
export type Candle = { time: number; close: number };

function candle(
	time: string | number,
	close: string | number,
	unit = 1,
): Candle {
	return { time: Number(time) * unit, close: Number(close) };
}

function ohlc(row: readonly (string | number)[]) {
	return candle(row[0], row[4]);
}

export function markets(asset: Asset, end: number) {
	const symbol = `${asset}USDT`;
	const dashed = `${asset}-USDT`;
	const pair = asset === "BTC" ? "XBTUSD" : "ETHUSD";
	const start = end - HISTORY * HOUR;
	const startAt = start / 1000;
	const endAt = end / 1000 - 1;
	const limit = HISTORY + 1; // Allow for the current, unfinished hour.
	const network = { timeout: 15000 };

	return [
		{
			venue: "gateio",
			market: `${asset}_USDT`,
			async read() {
				const rows = await new Gate({}, network).getSpotCandles({
					currency_pair: this.market,
					interval: "1h",
					limit,
				});
				return rows
					.filter((row) => String(row[7]) !== "false")
					.map((row) => candle(row[0], row[2], 1000));
			},
		},
		{
			venue: "kucoin",
			market: dashed,
			async read() {
				const { data } = await new Kucoin({}, network).getKlines({
					symbol: dashed,
					type: "1hour",
					startAt,
					endAt,
				});
				return data.map((row) => candle(row[0], row[2], 1000));
			},
		},
		{
			venue: "coinbase",
			market: `${asset}-USD`,
			async read() {
				const { candles } = await new Coinbase(
					{},
					network,
				).getPublicProductCandles({
					product_id: this.market,
					start: String(startAt),
					end: String(endAt),
					granularity: "ONE_HOUR",
					limit: HISTORY,
				});
				return candles.map((row) => candle(row.start, row.close, 1000));
			},
		},
		{
			venue: "hyperliquid",
			market: `${asset} perp`,
			async read() {
				const rows = await new Hyperliquid({}, network).getCandles({
					coin: asset,
					interval: "1h",
					startTime: start,
					endTime: end - 1,
				});
				return rows.map((row) => candle(row.t, row.c));
			},
		},
		{
			venue: "kraken",
			market: pair,
			async read() {
				const { result } = await new Kraken({}, network).getCandles({
					pair,
					interval: 60,
					since: startAt,
				});
				// Kraken can return a canonical pair name instead of the request alias.
				const rows = Object.values(result).find(
					(value) => typeof value !== "number",
				);
				if (!Array.isArray(rows)) throw new Error("Missing Kraken pair");
				return rows.map((row) => candle(row[0], row[4], 1000));
			},
		},
		{
			venue: "htx",
			market: symbol.toLowerCase(),
			async read() {
				const { data } = await new Htx({}, network).getKlines({
					symbol: this.market,
					period: "60min",
					size: limit,
				});
				return data.map((row) => candle(row.id, row.close, 1000));
			},
		},
		{
			venue: "binance",
			market: symbol,
			async read() {
				const rows = await new Binance({}, network).getKlines({
					symbol,
					interval: "1h",
					limit,
				});
				return rows.map(ohlc);
			},
		},
		{
			venue: "bybit",
			market: symbol,
			async read() {
				const { result } = await new Bybit({}, network).getKline({
					symbol,
					category: "spot",
					interval: "60",
					limit,
				});
				return result.list.map(ohlc);
			},
		},
		{
			venue: "okx",
			market: dashed,
			async read() {
				const rows = await new Okx({}, network).getCandles({
					instId: dashed,
					bar: "1H",
					limit: String(limit),
				});
				return rows.filter((row) => row[8] === "1").map(ohlc);
			},
		},
		{
			venue: "bitget",
			market: symbol,
			async read() {
				const { data } = await new Bitget({}, network).getCandles({
					category: "SPOT",
					symbol,
					interval: "1H",
					limit: String(limit),
				});
				return data.map(ohlc);
			},
		},
	] as const;
}

export type Venue = ReturnType<typeof markets>[number]["venue"];
