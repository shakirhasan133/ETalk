import dns from 'dns';
import express from 'express';

try {
  dns.setDefaultResultOrder('ipv4first');
} catch (e) {
  // Ignore if not supported in node version
}
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { ENV } from './config/env';
import { connectDB } from './config/db';
import { apiRateLimiter } from './middlewares/rateLimiter';
import roomRoutes from './routes/roomRoutes';
import inviteRoutes from './routes/inviteRoutes';
import { setupSocketSignaling } from './socket/signaling';

const app = express();
const server = http.createServer(app);

// Socket.io initialization with CORS
const io = new Server(server, {
  cors: {
    origin: 'http://localhost:3000', // Allow all client origins during development
    methods: ['GET', 'POST'],
  },
});

// Middleware
app.use(cors({ origin: 'http://localhost:3000' }));
app.use(express.json());
app.use('/api', apiRateLimiter);

// REST API Routes
app.use('/api/rooms', roomRoutes);
app.use('/api/invites', inviteRoutes);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Initialize Socket.io signaling
setupSocketSignaling(io);

// Start server after connecting to MongoDB
async function startServer() {
  try {
    await connectDB();
    const port = parseInt(ENV.PORT, 10);
    server.listen(port, () => {
      console.log(`[Server] ETalk Backend running on port ${port}`);
    });
  } catch (error) {
    console.error('[Server] Fatal error during startup:', error);
    process.exit(1);
  }
}

startServer();
