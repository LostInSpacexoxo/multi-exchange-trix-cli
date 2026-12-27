import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";

const root = resolve(".local");
mkdirSync(root, { recursive: true });
const dir = mkdtempSync(join(root, "verify-"));
const env = { ...process.env, TMPDIR: dir };
const run = (command, args, cwd = dir) =>
	execFileSync(command, args, { cwd, env, encoding: "utf8" });

try {
	const [pkg] = JSON.parse(
		run(
			"npm",
			["pack", "--silent", "--json", "--pack-destination", dir],
			process.cwd(),
		),
	);
	const files = pkg.files.map((f) => f.path);
	for (const file of files)
		assert.match(
			file,
			/^(?:LICENSE|README\.md|package\.json|dist\/(?:cli|index|markets|trix)\.(?:js|d\.ts))$/,
		);
	for (const required of [
		"LICENSE",
		"README.md",
		"dist/index.d.ts",
		"dist/cli.js",
	])
		assert.ok(files.includes(required), `Missing ${required}`);

	const archive = join(dir, pkg.filename);
	const content = gunzipSync(readFileSync(archive)).toString("utf8");
	const checks = [
		/[\\/](?:home|Users|root|workspaces?|private|tmp)[\\/]/i,
		/-----BEGIN [\w ]*PRIVATE KEY-----/,
		/\b(?:gh[pousr]_|github_pat_|npm_|sk-|AKIA|ASIA)[A-Za-z0-9_-]{16,}/,
		/(?:api[_-]?key|secret|password|passphrase|access[_-]?token|_authToken)["']?\s*[:=]\s*["']?[^\s"',}]{4,}/i,
		/(?:bearer\s+|:\/\/[^/\s]+:[^/\s]+@)/i,
	];
	if (checks.some((pattern) => pattern.test(content)))
		throw new Error("Possible private path or credential in archive");
	console.log(`PASS ${pkg.id} archive scan (${files.length} files)`);

	writeFileSync(
		join(dir, "package.json"),
		JSON.stringify({ private: true, type: "module" }),
	);
	run("npm", [
		"install",
		"--omit=dev",
		"--ignore-scripts",
		"--no-audit",
		"--no-fund",
		archive,
	]);
	// Prevent a missing dependency from resolving against the checkout above us.
	const node = (...args) =>
		run(process.execPath, ["--permission", `--allow-fs-read=${dir}`, ...args]);
	const cli = join("node_modules", ".bin", pkg.name);
	assert.equal(node(cli, "--version").trim(), pkg.version);
	assert.match(node(cli, "--help"), /--signal/);
	node(
		"--input-type=module",
		"-e",
		`
    import assert from "node:assert/strict";
    import { compare, trix } from "multi-exchange-trix-cli";
    assert.equal(typeof compare, "function");
    assert.equal(trix([10,10,10,10,37],2,0).trix,80);
  `,
	);
	console.log("PASS isolated install, CLI and ESM import");
} finally {
	rmSync(dir, { recursive: true, force: true });
}
