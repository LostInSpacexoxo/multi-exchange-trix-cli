export interface Reading {
	trix: number;
	signal: number | null;
	cross: "up" | "down" | "none" | null;
}

export function minimumCloses(period: number, signalPeriod: number): number {
	if (!Number.isSafeInteger(period) || period < 1)
		throw new RangeError("period must be a positive integer");
	if (!Number.isSafeInteger(signalPeriod) || signalPeriod < 0)
		throw new RangeError("signal period must be a non-negative integer");
	// Three EMA warmups, two values for the change, then enough for two signals.
	return 3 * (period - 1) + 2 + signalPeriod;
}

function ema(values: readonly number[], period: number): number[] {
	if (period === 1) return values.slice();
	const alpha = 2 / (period + 1);
	let current = values.slice(0, period).reduce((sum, x) => sum + x, 0) / period;
	const result = [current];
	for (let i = period; i < values.length; i++) {
		current += alpha * (values[i] - current);
		result.push(current);
	}
	return result;
}

/** Latest reading from consecutive, oldest-first closes. Zero disables the signal. */
export function trix(
	closes: readonly number[],
	period = 15,
	signalPeriod = 9,
): Reading {
	const minimum = minimumCloses(period, signalPeriod);
	if (closes.length < minimum)
		throw new RangeError(`Need at least ${minimum} closes`);
	if (closes.some((x) => !Number.isFinite(x) || x <= 0))
		throw new RangeError("Closes must be finite and positive");

	const smooth = ema(ema(ema(closes, period), period), period);
	const changes = smooth
		.slice(1)
		.map((value, i) => (100 * (value - smooth[i])) / smooth[i]);
	if (changes.some((x) => !Number.isFinite(x)))
		throw new RangeError("Non-finite TRIX");
	const latest = changes[changes.length - 1];
	if (!signalPeriod) return { trix: latest, signal: null, cross: null };

	const signals = ema(changes, signalPeriod);
	const signal = signals[signals.length - 1];
	const previous = changes[changes.length - 2] - signals[signals.length - 2];
	let cross: Reading["cross"] = "none";
	if (previous <= 0 && latest > signal) cross = "up";
	if (previous >= 0 && latest < signal) cross = "down";
	return { trix: latest, signal, cross };
}
