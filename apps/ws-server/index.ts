import { config } from "dotenv";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";

// Load env from repo root regardless of CWD; safe for all platforms
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
config({ path: resolve(__dirname, "../../.env") });
import { WebSocketServer } from "ws";
console.log("Environment variables loaded:", {
    DATABASE_URL: process.env.DATABASE_URL ? "Loaded" : "Missing",
});
// Import prisma after env is loaded to avoid missing DATABASE_URL
const { prisma } = await import("@repo/db");

const server = new WebSocketServer({
  port: 8080,
});

server.on('connection', async (socket) => {
    await prisma.user.create({
        data: {
            name: Math.random().toString(36).substring(2, 15),
            email: Math.random().toString(36).substring(2, 15) + '@example.com'
        }
    });
    socket.send('Data saved to database!');
}); 

console.log('WebSocket server is running on ws://localhost:8080');