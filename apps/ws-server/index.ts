import "@repo/env";  // MUST be first, before all other imports
import { WebSocketServer } from "ws";
import { prisma } from "@repo/db";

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