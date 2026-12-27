#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { type Comparison, compare } from "./index.js";

const help = `Usage: multi-exchange-trix-cli [options]

Compare hourly TRIX on public candles from ten venues.

  --asset BTC|ETH   Base asset (default BTC)
  --period N        Triple EMA period (default 15)
  --signal N        Signal EMA period (default 9, 0 disables)
  --json            Print full-precision JSON
  -h, --help        Show help
  -v, --version     Show version`;

function table(result: Comparison) {
	const { closedAt, bars, rows, period, signalPeriod, errors } = result;
	if (closedAt) {
		console.log(
			`Closed ${closedAt} | ${bars} hourly bars | TRIX ${period} | Signal ${signalPeriod || "off"}`,
		);
		function line(
			venue: string,
			market: string,
			value: string,
			signal: string,
			cross: string,
		) {
			console.log(
				[
					venue.padEnd(12),
					market.padEnd(10),
					value.padStart(12),
					signal.padStart(12),
					cross,
				].join("  "),
			);
		}
		line("Venue", "Market", "TRIX %", "Signal %", "Cross");
		for (const row of rows)
			line(
				row.venue,
				row.market,
				row.trix.toFixed(6),
				row.signal?.toFixed(6) ?? "-",
				row.cross ?? "-",
			);
	}
	for (const error of errors) console.error(`${error.venue}  ${error.message}`);
}

function integer(value: string | undefined, name: string) {
	if (value === undefined) return undefined;
	if (!/^\d+$/.test(value))
		throw new RangeError(`--${name} requires an integer`);
	return Number(value);
}

async function main() {
	const { values } = parseArgs({
		options: {
			help: { type: "boolean", short: "h" },
			version: { type: "boolean", short: "v" },
			asset: { type: "string", default: "BTC" },
			period: { type: "string" },
			signal: { type: "string" },
			json: { type: "boolean" },
		},
	});
	if (values.help) return console.log(help);
	if (values.version) {
		const manifest = readFileSync(
			new URL("../package.json", import.meta.url),
			"utf8",
		);
		return console.log(JSON.parse(manifest).version);
	}
	const asset = values.asset.toUpperCase();
	if (asset !== "BTC" && asset !== "ETH")
		throw new RangeError("asset must be BTC or ETH");
	const result = await compare({
		asset,
		period: integer(values.period, "period"),
		signalPeriod: integer(values.signal, "signal"),
	});
	if (values.json) console.log(JSON.stringify(result));
	else table(result);
	if (result.errors.length) process.exitCode = 1;
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});
