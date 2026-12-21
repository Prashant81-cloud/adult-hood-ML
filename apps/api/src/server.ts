import http from "node:http";
import app from "./app.js";
import connectToDB from "./config/db.js";
import { env } from "./config/env.js";
import { initSocketServer } from "./realtime/socket.js";

const startServer = async (): Promise<void> => {
  try {
    await connectToDB();

    const server = http.createServer(app);
    initSocketServer(server);

    server.listen(env.PORT, () => {
      console.log(`Server listening on port ${env.PORT}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

startServer();
