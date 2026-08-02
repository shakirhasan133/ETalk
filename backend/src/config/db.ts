import { MongoClient, Db, Collection } from 'mongodb';
import dns from 'dns';
import { ENV } from './env';
import { Room, RoomMember, Invite } from '../types';

let client: MongoClient | null = null;
let db: Db | null = null;

async function setupIndexes() {
  await getRoomsCollection().createIndex({ roomId: 1 }, { unique: true });
  await getRoomsCollection().createIndex({ language: 1, isPrivate: 1 });
  await getRoomMembersCollection().createIndex({ roomId: 1, userId: 1 }, { unique: true });
  await getRoomMembersCollection().createIndex({ socketId: 1 });
  await getInvitesCollection().createIndex({ code: 1 }, { unique: true });
}

export async function connectDB(): Promise<Db> {
  if (db) return db;

  const maskedUri = ENV.MONGODB_URI.replace(/:([^@]+)@/, ':****@');
  console.log(`[Database] Connecting to MongoDB: ${maskedUri}`);

  try {
    client = new MongoClient(ENV.MONGODB_URI);
    await client.connect();
    db = client.db(ENV.DB_NAME);
    console.log(`[Database] Successfully connected to MongoDB database: ${ENV.DB_NAME}`);

    await setupIndexes();
    return db;
  } catch (error: any) {
    if (error && (error.code === 'ECONNREFUSED' || error.syscall === 'querySrv')) {
      console.warn('[Database] SRV DNS resolution failed with local DNS. Attempting fallback to public DNS (8.8.8.8)...');
      try {
        dns.setServers(['8.8.8.8', '1.1.1.1']);
        client = new MongoClient(ENV.MONGODB_URI);
        await client.connect();
        db = client.db(ENV.DB_NAME);
        console.log(`[Database] Successfully connected to MongoDB database: ${ENV.DB_NAME}`);

        await setupIndexes();
        return db;
      } catch (retryErr) {
        console.error('[Database] Failed to connect after DNS fallback:', retryErr);
        throw retryErr;
      }
    }
    console.error('[Database] Failed to connect to MongoDB:', error);
    throw error;
  }
}

export function getDb(): Db {
  if (!db) {
    throw new Error('Database not initialized. Call connectDB() first.');
  }
  return db;
}

export function getRoomsCollection(): Collection<Room> {
  return getDb().collection<Room>('rooms');
}

export function getRoomMembersCollection(): Collection<RoomMember> {
  return getDb().collection<RoomMember>('roomMembers');
}

export function getInvitesCollection(): Collection<Invite> {
  return getDb().collection<Invite>('invites');
}

export async function closeDB(): Promise<void> {
  if (client) {
    await client.close();
    client = null;
    db = null;
    console.log('[Database] MongoDB connection closed.');
  }
}
