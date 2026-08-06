import { Room } from '../types';

function getApiBaseUrl(): string {
  let url = process.env.NEXT_PUBLIC_API_URL;
  if (!url) {
    if (typeof window !== 'undefined') {
      const host = window.location.hostname || 'localhost';
      url = `http://${host}:5000/api`;
    } else {
      url = 'http://localhost:5000/api';
    }
  }

  // Clean whitespace and trailing slashes
  url = url.trim().replace(/\/+$/, '');

  // Ensure /api path is present
  if (!url.endsWith('/api')) {
    url = `${url}/api`;
  }

  return url;
}

export async function fetchRooms(language?: string, search?: string): Promise<Room[]> {
  const params = new URLSearchParams();
  if (language && language !== 'All') params.append('language', language);
  if (search) params.append('search', search);

  const res = await fetch(`${getApiBaseUrl()}/rooms?${params.toString()}`);
  if (!res.ok) throw new Error('Failed to fetch rooms');
  const data = await res.json();
  return data.rooms;
}

export async function fetchRoom(id: string): Promise<{ room: Room; members: any[]; participantCount: number }> {
  const res = await fetch(`${getApiBaseUrl()}/rooms/${id}`);
  if (!res.ok) throw new Error('Failed to fetch room details');
  const data = await res.json();
  return data;
}

export async function createRoom(payload: {
  title: string;
  language: string;
  description?: string;
  isPrivate: boolean;
  passcode?: string;
  hostUserId: string;
  hostName: string;
}): Promise<Room> {
  const res = await fetch(`${getApiBaseUrl()}/rooms`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || data.errors?.[0]?.message || 'Failed to create room');
  }
  return data.room;
}

export async function joinRoom(id: string, payload: { userId: string; displayName: string; passcode?: string }): Promise<Room> {
  const res = await fetch(`${getApiBaseUrl()}/rooms/${id}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to join room');
  }
  return data.room;
}

export async function createInvite(roomId: string): Promise<{ code: string; inviteUrl: string }> {
  const res = await fetch(`${getApiBaseUrl()}/invites`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ roomId }),
  });
  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Failed to generate invite');
  }
  return data;
}

export async function getInvite(code: string): Promise<{ roomId: string; room: Room }> {
  const res = await fetch(`${getApiBaseUrl()}/invites/${code}`);
  if (!res.ok) throw new Error('Invalid invite link');
  const data = await res.json();
  return data;
}
