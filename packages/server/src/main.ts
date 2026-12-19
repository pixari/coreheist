import { matchServer } from './server.ts';

const port = Number(process.env.PORT ?? 2567);
await matchServer().listen(port);
console.log(`match server on :${port}`);
