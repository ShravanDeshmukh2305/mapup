import { createServer } from "./server.js";

const { server, store } = await createServer();
const port = Number(process.env.PORT) || 3001;

server.listen(port, "0.0.0.0", () => {
  console.log(`Geofence API listening on port ${port} (${store.mode} store)`);
});
