import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import nock from "nock";
import { compare, trix } from "../dist/index.js";
import { end, hour, mockMarkets } from "./fixtures.mjs";

beforeEach((t) => {
	t.mock.method(Date, "now", () => end + hour / 2);
});
afterEach(() => {
	const pending = nock.pendingMocks();
	nock.cleanAll();
	assert.deepEqual(pending, []);
});

test("ten SDKs read equivalent closes, dropping the open candle", async () => {
	mockMarkets();
	const result = await compare();
	assert.deepEqual(result.errors, []);
	assert.equal(result.rows.length, 10);
	assert.equal(result.closedAt, new Date(end).toISOString());
	assert.equal(result.bars, 200);
	const expected = trix(
		Array.from(
			{ length: 200 },
			(_, i) => 10000 + 2 * i + Math.round(75 * Math.sin(i / 9)),
		),
	);
	for (const { venue, market, ...reading } of result.rows) {
		assert.ok(market);
		assert.deepEqual(reading, expected, venue);
	}
});

test("a late Coinbase bar and a gap shorten every venue's history", async () => {
	mockMarkets({ asset: "ETH", omit: [1, 70] });
	const result = await compare({ asset: "ETH", signalPeriod: 0 });
	assert.deepEqual(result.errors, []);
	assert.equal(result.closedAt, new Date(end - hour).toISOString());
	assert.equal(result.bars, 68);
	assert.equal(result.rows.length, 10);
	assert.equal(new Set(result.rows.map((row) => row.trix)).size, 1);
	assert.ok(
		result.rows.every((row) => row.cross === null && row.signal === null),
	);
});

test("failed venue is identified without losing other readings", async () => {
	mockMarkets({ coinbaseStatus: 503 });
	const result = await compare();
	assert.equal(result.rows.length, 9);
	assert.deepEqual(
		result.errors.map((e) => e.venue),
		["coinbase"],
	);
});

test("bad options fail before requests", async () => {
	nock.disableNetConnect();
	await assert.rejects(compare({ asset: "unknown" }), /asset/);
	await assert.rejects(compare({ period: 100 }), /200/);
});

test("conflicting duplicate closes break the run, never silently overwriting one another", async () => {
	mockMarkets({ conflict: true });
	const result = await compare();
	assert.equal(result.closedAt, new Date(end - 2 * hour).toISOString());
	assert.equal(result.bars, 198);
	assert.equal(result.rows.length, 10);
});

test("OKX confirmation can lag the UTC boundary", async () => {
	mockMarkets({ unconfirmed: true });
	const result = await compare();
	assert.equal(result.closedAt, new Date(end - hour).toISOString());
	assert.equal(result.bars, 199);
});

test("sparse Coinbase data cannot be compressed into a valid run", async () => {
	mockMarkets({ omit: [50, 100, 150, 200] });
	const result = await compare();
	assert.deepEqual(result.errors, [
		{ venue: "coinbase", message: "Need 53 consecutive closed hours" },
	]);
	assert.equal(result.rows.length, 9);
});

test("no common window when the only Coinbase run requires an unfinished OKX bar", async () => {
	mockMarkets({ omit: [54, 104, 154], unconfirmed: true });
	const result = await compare();
	assert.equal(result.closedAt, null);
	assert.equal(result.bars, 0);
	assert.deepEqual(result.rows, []);
	assert.equal(result.errors.length, 10);
	assert.ok(
		result.errors.every((e) => e.message === "No shared contiguous window"),
	);
});

test("the latest Coinbase price changes only its own signal and cross", async () => {
	mockMarkets({ coinbaseLast: 13000 });
	const result = await compare();
	assert.equal(result.rows.length, 10);
	for (const row of result.rows) {
		if (row.venue === "coinbase") {
			assert.equal(row.cross, "up");
			assert.ok(row.trix > row.signal);
		} else {
			assert.equal(row.cross, "none");
			assert.ok(row.trix < row.signal);
		}
	}
});
