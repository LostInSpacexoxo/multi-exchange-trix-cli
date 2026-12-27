import {
	type Asset,
	type Candle,
	HISTORY,
	HOUR,
	markets,
	type Venue,
} from "./markets.js";
import { minimumCloses, type Reading, trix } from "./trix.js";

export type { Asset, Venue } from "./markets.js";
export { type Reading, trix } from "./trix.js";

export interface Options {
	asset?: Asset;
	period?: number;
	signalPeriod?: number;
}

interface Market {
	venue: Venue;
	market: string;
}
export interface Comparison {
	asset: Asset;
	period: number;
	signalPeriod: number;
	closedAt: string | null;
	bars: number;
	rows: (Market & Reading)[];
	errors: { venue: Venue; message: string }[];
}

// Index by UTC hour, so a missing or conflicting bucket breaks the EMA run.
function history(candles: Candle[], end: number) {
	const closes = Array<number>(HISTORY).fill(NaN);
	const seen = new Set<number>();
	for (const { time, close } of candles) {
		const index = HISTORY + (time - end) / HOUR;
		if (!Number.isInteger(index) || index < 0 || index >= HISTORY) continue;
		if (seen.has(index) && closes[index] !== close) closes[index] = NaN;
		else closes[index] = close;
		seen.add(index);
	}
	let run = 0;
	const lengths = closes.map((x) => {
		run = Number.isFinite(x) && x > 0 ? run + 1 : 0;
		return run;
	});
	return { closes, lengths };
}

/** Compare the newest complete hourly window shared by the responding venues. */
export async function compare({
	asset = "BTC",
	period = 15,
	signalPeriod = 9,
}: Options = {}): Promise<Comparison> {
	if (asset !== "BTC" && asset !== "ETH")
		throw new RangeError("asset must be BTC or ETH");
	const minimum = minimumCloses(period, signalPeriod);
	if (minimum > HISTORY)
		throw new RangeError(`Periods require more than ${HISTORY} closes`);

	const end = Math.floor(Date.now() / HOUR) * HOUR;
	const sources = markets(asset, end);
	const responses = await Promise.allSettled(
		sources.map((source) => source.read()),
	);
	const result: Comparison = {
		asset,
		period,
		signalPeriod,
		closedAt: null,
		bars: 0,
		rows: [],
		errors: [],
	};
	const usable = [];
	for (const [i, response] of responses.entries()) {
		const { venue, market } = sources[i];
		if (response.status === "rejected") {
			const reason = response.reason;
			const status = reason?.statusCode ?? reason?.response?.status;
			result.errors.push({
				venue,
				message:
					typeof status === "number"
						? `HTTP ${status}`
						: "Public candle request failed",
			});
			continue;
		}
		const series = history(response.value, end);
		if (Math.max(...series.lengths) < minimum) {
			result.errors.push({
				venue,
				message: `Need ${minimum} consecutive closed hours`,
			});
			continue;
		}
		usable.push({ venue, market, ...series });
	}
	if (!usable.length) return result;
	for (let i = HISTORY - 1; i >= minimum - 1; i--) {
		const bars = Math.min(...usable.map((s) => s.lengths[i]));
		if (bars < minimum) continue;
		result.closedAt = new Date(end - (HISTORY - 1 - i) * HOUR).toISOString();
		result.bars = bars;
		result.rows = usable.map(({ venue, market, closes }) => ({
			venue,
			market,
			...trix(closes.slice(i + 1 - bars, i + 1), period, signalPeriod),
		}));
		return result;
	}
	for (const { venue } of usable)
		result.errors.push({ venue, message: "No shared contiguous window" });
	return result;
}
