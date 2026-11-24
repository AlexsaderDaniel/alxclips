import { startFakeLive } from "./server";

const f = await startFakeLive({ port: Number(process.env.FAKE_LIVE_PORT ?? 4010) });
console.log(`Twitch falsa em http://localhost:${f.port}  (canal: ${f.channelLogin})`);
process.on("SIGINT", () => void f.close().then(() => process.exit(0)));
