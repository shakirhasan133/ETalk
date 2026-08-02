export interface Room {
  _id?: string;
  roomId: string;
  title: string;
  language: string;
  description?: string;
  isPrivate: boolean;
  passcode?: string;
  maxParticipants: number;
  hostUserId: string;
  hostName: string;
  isLocked?: boolean;
  isInviteDisabled?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RoomMember {
  _id?: string;
  roomId: string;
  userId: string;
  displayName: string;
  socketId: string;
  isMuted: boolean;
  forceMutedByHost?: boolean;
  seatIndex?: number;
  isHost: boolean;
  joinedAt: Date;
}

export interface Invite {
  _id?: string;
  code: string;
  roomId: string;
  isDisabled?: boolean;
  createdAt: Date;
}
