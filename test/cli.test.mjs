import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

function run(args, env = {}) {
	return spawnSync(
		process.execPath,
		["--import", "./test/offline.mjs", "dist/cli.js", ...args],
		{ encoding: "utf8", env: { ...process.env, ...env } },
	);
}

test("text output includes UTC close and ten markets", () => {
	const { status, stdout, stderr } = run([]);
	assert.equal(status, 0, stderr);
	assert.match(stdout, /2026-01-10T12:00:00.000Z/);
	assert.match(stdout, /coinbase\s+BTC-USD/);
	assert.equal(stdout.trim().split("\n").length, 12);
});

test("JSON keeps partial results and exit code marks failure", () => {
	const { status, stdout } = run(
		["--json", "--period", "10", "--signal", "0"],
		{ MOCK_COINBASE_FAILURE: "1" },
	);
	assert.equal(status, 1);
	const output = JSON.parse(stdout);
	assert.equal(output.period, 10);
	assert.equal(output.rows.length, 9);
	assert.equal(output.rows[0].signal, null);
	assert.equal(output.errors[0].venue, "coinbase");
});

test("reject malformed periods", () => {
	const { status, stderr } = run(["--period", "4x"]);
	assert.equal(status, 1);
	assert.match(stderr, /period/);
});

test("live tests are opt-in", () => {
	const result = spawnSync(process.execPath, ["scripts/live.mjs"], {
		encoding: "utf8",
		env: { ...process.env, RUN_LIVE_TESTS: "0" },
	});
	assert.equal(result.status, 0, result.stderr);
	assert.match(result.stdout, /SKIP/);
});
