import { end, hour, mockMarkets } from "./fixtures.mjs";

Date.now = () => end + hour / 2;
mockMarkets({
	coinbaseLast: 13000,
	coinbaseStatus: process.env.MOCK_COINBASE_FAILURE === "1" ? 503 : 200,
});
