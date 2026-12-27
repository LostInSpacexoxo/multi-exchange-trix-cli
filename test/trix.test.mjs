import assert from "node:assert/strict";
import test from "node:test";
import { trix } from "../dist/trix.js";

test("each EMA starts at its first full simple average", () => {
	// For a linear ramp and period two, each pass lags by half a step.
	const result = trix([1, 2, 3, 4, 5], 2, 0);
	assert.deepEqual(result, { trix: 40, signal: null, cross: null });
	assert.throws(() => trix([1, 2, 3, 4], 2, 0), /5 closes/);
});

test("signal uses percent changes, crossing from equality in either direction", () => {
	for (const [last, direction, expected] of [
		[130, "up", 30],
		[70, "down", -30],
	]) {
		const value = trix([100, 100, 100, last], 1, 2);
		assert.equal(value.cross, direction);
		assert.equal(value.trix, expected);
		assert.equal(value.signal, (expected * 2) / 3);
	}
	assert.equal(trix([100, 100, 100, 130, 195], 1, 2).cross, "none");
	assert.deepEqual(trix(Array(53).fill(10)), {
		trix: 0,
		signal: 0,
		cross: "none",
	});
	assert.throws(() => trix(Array(52).fill(10)), /53 closes/);
});

test("invalid inputs do not produce spurious indicators", () => {
	for (const invalid of [NaN, -1, 0, Infinity]) {
		assert.throws(() => trix([10, invalid], 1, 0), /positive/);
	}
	for (const period of [0, 1.5, -1, NaN])
		assert.throws(() => trix([], period), /period/);
	assert.throws(() => trix([], 1, -1), /signal/);
});

test("a step change passes through all three smoothers", () => {
	// For alpha 2/3 the final three EMA values are 28, 22 and 18.
	assert.equal(trix([10, 10, 10, 10, 37], 2, 0).trix, 80);
});

test("one-period EMA is the identity even with fractional changes", () => {
	const result = trix([10, 12, 11], 1, 1);
	assert.equal(result.signal, result.trix);
	assert.equal(result.cross, "none");
});
