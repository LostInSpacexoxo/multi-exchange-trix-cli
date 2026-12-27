if (process.env.RUN_LIVE_TESTS !== "1") {
	console.log("SKIP public venue checks (set RUN_LIVE_TESTS=1 to enable)");
} else {
	const { compare } = await import("../dist/index.js");
	const hour = 3600000;
	const boundary = Math.floor(Date.now() / hour) * hour;
	const { rows, closedAt, errors } = await compare();
	const close = Date.parse(closedAt);
	for (const { venue, message } of errors) {
		console.error(`FAIL ${venue} ${message}`);
		process.exitCode = 1;
	}
	for (const { venue, trix, signal, cross } of rows) {
		if (![boundary, boundary - hour].includes(close)) {
			console.error(`FAIL ${venue} stale or invalid shared close ${closedAt}`);
			process.exitCode = 1;
		} else if (
			!Number.isFinite(trix) ||
			!Number.isFinite(signal) ||
			!["up", "down", "none"].includes(cross)
		) {
			console.error(`FAIL ${venue} invalid reading`);
			process.exitCode = 1;
		} else {
			console.log(
				`PASS ${venue} ${closedAt} TRIX ${trix} signal ${signal} cross ${cross}`,
			);
		}
	}
	if (rows.length !== 10) process.exitCode = 1;
}
