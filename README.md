# multi-exchange-trix-cli

Compare hourly TRIX, its signal EMA and the latest crossing for BTC or ETH across ten venues. Every row uses the same UTC close and the same number of consecutive candles. The CLI and ESM library read public market data without credentials. They have no account or order operations.

## Install and run

Use Node.js 22.13 or newer and npm. From a source checkout, install the locked dependencies and build the CLI.

```sh
npm ci
npm run build
node dist/cli.js --help
```

These commands query public exchange endpoints.

```sh
node dist/cli.js
node dist/cli.js --asset ETH --period 12 --signal 9 --json
node dist/cli.js --asset BTC --signal 0
```

To install the v0.1.0 package locally from the checkout, pack it and install the archive in a separate directory.

```sh
npm pack
npm install --prefix .local/demo ./multi-exchange-trix-cli-0.1.0.tgz
.local/demo/node_modules/.bin/multi-exchange-trix-cli --version
.local/demo/node_modules/.bin/multi-exchange-trix-cli --asset BTC
```

## Reproduce a comparison offline

After the source build, run the CLI with the test transport. The output below comes from that offline run. All ten SDKs receive synthetic candles in their own formats. Only Coinbase has a higher final close in this fixture, so its TRIX crosses above its signal.

```sh
node --import ./test/offline.mjs dist/cli.js
```

```text
Closed 2026-01-10T12:00:00.000Z | 200 hourly bars | TRIX 15 | Signal 9
Venue         Market            TRIX %      Signal %  Cross
gateio        BTC_USDT        0.029497      0.040211  none
kucoin        BTC-USDT        0.029497      0.040211  none
coinbase      BTC-USD         0.078597      0.050031  up
hyperliquid   BTC perp        0.029497      0.040211  none
kraken        XBTUSD          0.029497      0.040211  none
htx           btcusdt         0.029497      0.040211  none
binance       BTCUSDT         0.029497      0.040211  none
bybit         BTCUSDT         0.029497      0.040211  none
okx           BTC-USDT        0.029497      0.040211  none
bitget        BTCUSDT         0.029497      0.040211  none
```

## Reading the results

- `--asset` defaults to BTC. Coinbase and Kraken use USD spot pairs. Hyperliquid uses the native perpetual. The other seven venues use USDT spot pairs. Instrument and quote differences can affect the comparison.
- `--period` defaults to 15. Each of three successive EMAs starts at the simple average of its first full period and uses a weight of `2 / (period + 1)` thereafter. TRIX is `100 × (current − previous) / previous` on the third EMA.
- `--signal` defaults to 9. The signal is an EMA of TRIX. An `up` cross moves from at or below the signal to above it. A `down` cross moves from at or above to below. Otherwise the result is `none`. Use `--signal 0` to omit the signal and cross calculations.
- `--json` preserves numeric precision and returns `null` for disabled fields. The table rounds percentages to six decimals. A failed venue appears in `errors` in JSON or on standard error in text mode. The CLI returns exit code 1 on invalid input or any venue failure, including when other rows are available.

### How the shared close is chosen

The scanner records the UTC hour boundary once before starting requests. It indexes the last 200 closed hours by candle **open** time and honors Gate and OKX completion flags. For [Coinbase public candles](https://docs.cdp.coinbase.com/api-reference/advanced-trade-api/rest-api/public/get-public-product-candles), it requests an explicit range in Unix seconds ending one second before the boundary and reads each object's `start` and `close`. Response order does not matter.

Identical duplicates count once. Missing hours, conflicting closes and invalid prices break the sequence. Each venue needs at least `3 × (period − 1) + 2 + signalPeriod` consecutive closes, including enough history to check the previous signal when enabled. The defaults need 53. Venues without enough history are reported as errors.

The scanner searches backward for the latest hour with enough history across all remaining venues. Each EMA uses the longest consecutive window shared at that close. Check `closedAt` and `bars` because a gap or delayed venue can move the comparison back in time. If no shared window exists, `rows` is empty and `closedAt` is `null`.

## ESM library

The package includes TypeScript declarations. Pass oldest-first, consecutive positive closes to `trix` for a local calculation.

```js
import { trix } from "multi-exchange-trix-cli";

console.log(trix([100, 100, 100, 130], 1, 2));
// { trix: 30, signal: 20, cross: 'up' }
```

Use `compare` for the same public reads as the CLI.

```js
import { compare } from "multi-exchange-trix-cli";

const result = await compare({ asset: "BTC", period: 15, signalPeriod: 9 });
console.log(result.closedAt, result.bars);
console.table(result.rows);
if (result.errors.length) console.error(result.errors);
```

## Siebly SDKs

This project uses the Siebly SDKs because their typed clients make venue-specific requests easy to build and check. For example, the Coinbase client accepts a typed granularity and the Hyperliquid client resolves asset metadata before requesting candles. The SDKs handle signing for authenticated methods. This scanner uses only public methods and leaves SDK broker and referral defaults intact.

| Venue | npm | GitHub |
| --- | --- | --- |
| gateio | [gateio-api](https://www.npmjs.com/package/gateio-api) | [gateio-api](https://github.com/sieblyio/gateio-api) |
| kucoin | [kucoin-api](https://www.npmjs.com/package/kucoin-api) | [kucoin-api](https://github.com/sieblyio/kucoin-api) |
| coinbase | [coinbase-api](https://www.npmjs.com/package/coinbase-api) | [coinbase-api](https://github.com/sieblyio/coinbase-api) |
| hyperliquid | [@siebly/hyperliquid-api](https://www.npmjs.com/package/@siebly/hyperliquid-api) | [hyperliquid-api](https://github.com/sieblyio/hyperliquid-api) |
| kraken | [@siebly/kraken-api](https://www.npmjs.com/package/@siebly/kraken-api) | [kraken-api](https://github.com/sieblyio/kraken-api) |
| htx | [@siebly/htx-api](https://www.npmjs.com/package/@siebly/htx-api) | [htx-api](https://github.com/sieblyio/htx-api) |
| binance | [binance](https://www.npmjs.com/package/binance) | [binance](https://github.com/sieblyio/binance) |
| bybit | [bybit-api](https://www.npmjs.com/package/bybit-api) | [bybit-api](https://github.com/sieblyio/bybit-api) |
| okx | [okx-api](https://www.npmjs.com/package/okx-api) | [okx-api](https://github.com/sieblyio/okx-api) |
| bitget | [bitget-api](https://www.npmjs.com/package/bitget-api) | [bitget-api](https://github.com/sieblyio/bitget-api) |

## Checks

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run verify:package
```

Offline tests intercept the real SDKs' HTTP requests with Nock and block outgoing connections. Package verification packs the project, scans the archive for unexpected files, common credential patterns and private paths, then installs it with runtime dependencies and checks the CLI and ESM export. Installation needs npm registry access.

`npm run test:live` skips by default. Where production public reads are permitted, run the following command for a BTC comparison. It prints PASS or FAIL per venue and exits nonzero on any failure, including a shared close more than one hour behind the latest closed candle.

```sh
RUN_LIVE_TESTS=1 npm run test:live
```

## License

[MIT](LICENSE)
