export interface Room {
  roomId: string;
  title: string;
  language: string;
  description?: string;
  isPrivate: boolean;
  passcode?: string;
  maxParticipants: number;
  hostUserId: string;
  hostName: string;
  createdAt: string;
  updatedAt: string;
  participantCount?: number;
  members?: RoomMember[];
}

export interface RoomMember {
  roomId: string;
  userId: string;
  displayName: string;
  socketId: string;
  isMuted: boolean;
  isHost: boolean;
  joinedAt: string;
}

export interface UserIdentity {
  id: string;
  displayName: string;
}
