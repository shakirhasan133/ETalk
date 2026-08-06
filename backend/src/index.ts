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

// Parse allowed origins dynamically for CORS
const getCorsOrigins = () => {
  const envOrigin = process.env.CLIENT_ORIGIN || ENV.CLIENT_ORIGIN;
  if (!envOrigin || envOrigin === '*') return '*';
  return envOrigin.split(',').map((o) => o.trim().replace(/\/+$/, ''));
};

const allowedOrigins = getCorsOrigins();

const corsOptions: cors.CorsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (e.g. mobile apps, curl)
    if (!origin) return callback(null, true);

    const cleanOrigin = origin.trim().replace(/\/+$/, '');

    if (allowedOrigins === '*') {
      return callback(null, true);
    }

    if (Array.isArray(allowedOrigins)) {
      if (allowedOrigins.includes('*') || allowedOrigins.includes(cleanOrigin)) {
        return callback(null, true);
      }
      // Allow Netlify & Vercel domains automatically
      if (cleanOrigin.endsWith('.netlify.app') || cleanOrigin.endsWith('.vercel.app')) {
        return callback(null, true);
      }
    }

    // Default permissive allow
    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept'],
};

// Apply CORS middleware & OPTIONS pre-flight
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

// Socket.io initialization with CORS
const io = new Server(server, {
  cors: {
    origin: corsOptions.origin as any,
    methods: ['GET', 'POST'],
    credentials: true,
  },
});

// Middleware
app.use(express.json());
app.use('/api', apiRateLimiter);

// REST API Routes
app.use('/api/rooms', roomRoutes);
app.use('/api/invites', inviteRoutes);

// Health check and root endpoints
app.get('/', (req, res) => {
  res.json({ message: 'ETalk Backend API is running', health: '/health' });
});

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
  }
}

startServer();

export default app;
