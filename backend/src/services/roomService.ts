import { getRoomsCollection, getRoomMembersCollection, getInvitesCollection } from '../config/db';
import { Room, RoomMember, Invite } from '../types';
import { cryptoRandomString } from '../utils/random';

// In-Memory Storage for Kicked Users per Room (expires when room is ended/deleted)
const kickedUsersMap = new Map<string, Set<string>>();

// In-Memory Storage for 30-Second Reconnection Grace Period Timers
const graceTimersMap = new Map<string, NodeJS.Timeout>();

export class RoomService {
  /**
   * Validates if a user is the legitimate host of a room.
   */
  static async validateHost(roomId: string, userId: string): Promise<boolean> {
    const roomsColl = getRoomsCollection();
    const room = await roomsColl.findOne({ roomId });
    return room ? room.hostUserId === userId : false;
  }

  static async createRoom(params: {
    title: string;
    language: string;
    description?: string;
    isPrivate: boolean;
    passcode?: string;
    hostUserId: string;
    hostName: string;
    maxParticipants?: number;
  }): Promise<Room> {
    const roomsColl = getRoomsCollection();
    const roomId = cryptoRandomString(8);

    const newRoom: Room = {
      roomId,
      title: params.title.trim(),
      language: params.language.trim(),
      description: params.description?.trim() || '',
      isPrivate: params.isPrivate,
      passcode: params.isPrivate && params.passcode ? params.passcode : undefined,
      maxParticipants: Math.min(Math.max(params.maxParticipants || 7, 2), 7), // Hard cap at 7
      hostUserId: params.hostUserId,
      hostName: params.hostName.trim(),
      isLocked: false,
      isInviteDisabled: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await roomsColl.insertOne(newRoom);
    return newRoom;
  }

  static async getPublicRooms(languageFilter?: string, searchQuery?: string) {
    const roomsColl = getRoomsCollection();
    const membersColl = getRoomMembersCollection();

    const query: any = { isPrivate: false };

    if (languageFilter && languageFilter !== 'All') {
      query.language = { $regex: new RegExp(`^${languageFilter}$`, 'i') };
    }

    if (searchQuery) {
      query.title = { $regex: new RegExp(searchQuery, 'i') };
    }

    const rooms = await roomsColl.find(query).sort({ createdAt: -1 }).toArray();

    // Fetch active member counts for each room
    const roomsWithMembers = await Promise.all(
      rooms.map(async (room) => {
        const members = await membersColl.find({ roomId: room.roomId }).toArray();
        return {
          ...room,
          participantCount: members.length,
          members,
        };
      })
    );

    return roomsWithMembers;
  }

  static async getRoomById(roomId: string) {
    const roomsColl = getRoomsCollection();
    const membersColl = getRoomMembersCollection();

    const room = await roomsColl.findOne({ roomId });
    if (!room) return null;

    const members = await membersColl.find({ roomId }).toArray();
    return {
      room,
      members,
      participantCount: members.length,
    };
  }

  /**
   * Server Validation for Room Join Permission
   */
  static async validateJoinRoom(params: {
    roomId: string;
    userId: string;
    displayName: string;
    passcode?: string;
  }): Promise<{ allowed: boolean; reason?: string; room?: Room }> {
    const roomsColl = getRoomsCollection();
    const membersColl = getRoomMembersCollection();

    const room = await roomsColl.findOne({ roomId: params.roomId });
    if (!room) {
      return { allowed: false, reason: 'Room not found' };
    }

    // Check if Room is Locked
    if (room.isLocked && room.hostUserId !== params.userId) {
      return { allowed: false, reason: 'Room Locked: Joining is disabled by the host.' };
    }

    // Check if User was Kicked by Host
    if (this.isUserKicked(params.roomId, params.userId)) {
      return { allowed: false, reason: 'You have been kicked from this room by the host.' };
    }

    // Check Passcode for Private Room
    if (room.isPrivate && room.passcode && room.passcode !== params.passcode && room.hostUserId !== params.userId) {
      return { allowed: false, reason: 'Invalid room passcode' };
    }

    const members = await membersColl.find({ roomId: params.roomId }).toArray();
    
    // Check if room is full
    const existingMember = members.find((m) => m.userId === params.userId);
    if (!existingMember && members.length >= (room.maxParticipants || 7)) {
      return { allowed: false, reason: 'Room Full: Maximum capacity reached.' };
    }

    return { allowed: true, room };
  }

  static async addOrUpdateMember(params: {
    roomId: string;
    userId: string;
    displayName: string;
    socketId: string;
  }): Promise<RoomMember> {
    const membersColl = getRoomMembersCollection();
    const roomsColl = getRoomsCollection();

    const room = await roomsColl.findOne({ roomId: params.roomId });
    const isHost = room?.hostUserId === params.userId;

    const existing = await membersColl.findOne({ roomId: params.roomId, userId: params.userId });
    const isMuted = existing?.isMuted ?? false;
    const forceMutedByHost = existing?.forceMutedByHost ?? false;

    await membersColl.updateOne(
      { roomId: params.roomId, userId: params.userId },
      {
        $set: {
          displayName: params.displayName,
          socketId: params.socketId,
          isHost,
        },
        $setOnInsert: {
          isMuted,
          forceMutedByHost,
          joinedAt: new Date(),
        },
      },
      { upsert: true }
    );

    const updated = await membersColl.findOne({ roomId: params.roomId, userId: params.userId });
    return (
      updated || {
        roomId: params.roomId,
        userId: params.userId,
        displayName: params.displayName,
        socketId: params.socketId,
        isMuted,
        forceMutedByHost,
        isHost,
        joinedAt: new Date(),
      }
    );
  }

  static async removeMemberBySocketId(socketId: string): Promise<{ roomId: string; userId: string; remainingCount: number; wasHost: boolean } | null> {
    const membersColl = getRoomMembersCollection();
    const member = await membersColl.findOne({ socketId });
    if (!member) return null;

    await membersColl.deleteOne({ socketId });

    const remainingMembers = await membersColl.find({ roomId: member.roomId }).toArray();

    // Auto-delete room if empty
    if (remainingMembers.length === 0) {
      await this.deleteRoomInternal(member.roomId);
    }

    return {
      roomId: member.roomId,
      userId: member.userId,
      remainingCount: remainingMembers.length,
      wasHost: member.isHost,
    };
  }

  static async removeMember(roomId: string, userId: string): Promise<number> {
    const membersColl = getRoomMembersCollection();
    await membersColl.deleteOne({ roomId, userId });
    const remaining = await membersColl.find({ roomId }).toArray();
    if (remaining.length === 0) {
      await this.deleteRoomInternal(roomId);
    }
    return remaining.length;
  }

  /**
   * Force Mute or Unmute status updates
   */
  static async updateMuteStatus(
    roomId: string,
    userId: string,
    isMuted: boolean,
    forceByHost: boolean = false
  ): Promise<{ success: boolean; isForceMuted?: boolean }> {
    const membersColl = getRoomMembersCollection();
    const member = await membersColl.findOne({ roomId, userId });
    if (!member) return { success: false };

    // Prevent user from unmuting if force-muted by host
    if (!isMuted && member.forceMutedByHost && !forceByHost) {
      return { success: false, isForceMuted: true };
    }

    const updateFields: any = { isMuted };
    if (forceByHost) {
      updateFields.forceMutedByHost = isMuted;
    }

    const result = await membersColl.updateOne(
      { roomId, userId },
      { $set: updateFields }
    );
    return { success: result.modifiedCount > 0 };
  }

  static async muteAllNonHosts(roomId: string, hostUserId: string, forceByHost: boolean = true): Promise<boolean> {
    const membersColl = getRoomMembersCollection();
    await membersColl.updateMany(
      { roomId, userId: { $ne: hostUserId } },
      { $set: { isMuted: true, forceMutedByHost: forceByHost } }
    );
    return true;
  }

  static async unmuteAllNonHosts(roomId: string, hostUserId: string): Promise<boolean> {
    const membersColl = getRoomMembersCollection();
    await membersColl.updateMany(
      { roomId, userId: { $ne: hostUserId } },
      { $set: { isMuted: false, forceMutedByHost: false } }
    );
    return true;
  }

  /**
   * Kicked Users Tracking Memory
   */
  static isUserKicked(roomId: string, userId: string): boolean {
    const roomKickedSet = kickedUsersMap.get(roomId);
    return roomKickedSet ? roomKickedSet.has(userId) : false;
  }

  static async kickUser(roomId: string, hostUserId: string, targetUserId: string): Promise<{ success: boolean; targetSocketId?: string }> {
    if (!(await this.validateHost(roomId, hostUserId))) {
      return { success: false };
    }

    const membersColl = getRoomMembersCollection();
    const member = await membersColl.findOne({ roomId, userId: targetUserId });
    const targetSocketId = member?.socketId;

    // Record kicked user in memory
    if (!kickedUsersMap.has(roomId)) {
      kickedUsersMap.set(roomId, new Set());
    }
    kickedUsersMap.get(roomId)!.add(targetUserId);

    await this.removeMember(roomId, targetUserId);
    return { success: true, targetSocketId };
  }

  static async kickAllNonHosts(roomId: string, hostUserId: string): Promise<string[]> {
    if (!(await this.validateHost(roomId, hostUserId))) {
      return [];
    }

    const membersColl = getRoomMembersCollection();
    const nonHosts = await membersColl.find({ roomId, userId: { $ne: hostUserId } }).toArray();
    const socketIds = nonHosts.map((m) => m.socketId).filter(Boolean);

    if (!kickedUsersMap.has(roomId)) {
      kickedUsersMap.set(roomId, new Set());
    }
    const kickedSet = kickedUsersMap.get(roomId)!;
    nonHosts.forEach((m) => kickedSet.add(m.userId));

    await membersColl.deleteMany({ roomId, userId: { $ne: hostUserId } });
    return socketIds;
  }

  /**
   * Host Ownership Transfer
   */
  static async transferHost(roomId: string, currentHostUserId: string, targetUserId: string): Promise<{ success: boolean; newHostName?: string }> {
    const roomsColl = getRoomsCollection();
    const membersColl = getRoomMembersCollection();

    const room = await roomsColl.findOne({ roomId });
    if (!room || room.hostUserId !== currentHostUserId) {
      return { success: false };
    }

    const targetMember = await membersColl.findOne({ roomId, userId: targetUserId });
    if (!targetMember) return { success: false };

    // Update Room host details
    await roomsColl.updateOne(
      { roomId },
      { $set: { hostUserId: targetUserId, hostName: targetMember.displayName, updatedAt: new Date() } }
    );

    // Update member isHost flags
    await membersColl.updateOne({ roomId, userId: currentHostUserId }, { $set: { isHost: false } });
    await membersColl.updateOne({ roomId, userId: targetUserId }, { $set: { isHost: true } });

    return { success: true, newHostName: targetMember.displayName };
  }

  /**
   * Auto-transfer host role to next member when host leaves without ending room
   */
  static async autoTransferHostOnLeave(roomId: string, leavingHostUserId: string): Promise<{ newHostUserId?: string; newHostName?: string } | null> {
    const membersColl = getRoomMembersCollection();
    const roomsColl = getRoomsCollection();

    const remainingMembers = await membersColl.find({ roomId, userId: { $ne: leavingHostUserId } }).sort({ joinedAt: 1 }).toArray();
    if (remainingMembers.length === 0) {
      await this.deleteRoomInternal(roomId);
      return null;
    }

    const newHost = remainingMembers[0];
    await roomsColl.updateOne(
      { roomId },
      { $set: { hostUserId: newHost.userId, hostName: newHost.displayName, updatedAt: new Date() } }
    );

    await membersColl.updateOne({ roomId, userId: newHost.userId }, { $set: { isHost: true } });
    return { newHostUserId: newHost.userId, newHostName: newHost.displayName };
  }

  /**
   * Lock & Unlock Room
   */
  static async setRoomLock(roomId: string, hostUserId: string, isLocked: boolean): Promise<boolean> {
    if (!(await this.validateHost(roomId, hostUserId))) return false;
    const roomsColl = getRoomsCollection();
    const result = await roomsColl.updateOne({ roomId }, { $set: { isLocked, updatedAt: new Date() } });
    return result.modifiedCount > 0;
  }

  /**
   * Change Room Title, Language, Max Participants
   */
  static async updateRoomSettings(
    roomId: string,
    hostUserId: string,
    updates: { title?: string; language?: string; description?: string; maxParticipants?: number }
  ): Promise<boolean> {
    if (!(await this.validateHost(roomId, hostUserId))) return false;
    const roomsColl = getRoomsCollection();

    const setFields: any = { updatedAt: new Date() };
    if (updates.title) setFields.title = updates.title.trim();
    if (updates.language) setFields.language = updates.language.trim();
    if (updates.description !== undefined) setFields.description = updates.description.trim();
    if (updates.maxParticipants) setFields.maxParticipants = Math.min(Math.max(updates.maxParticipants, 2), 7);

    const result = await roomsColl.updateOne({ roomId }, { $set: setFields });
    return result.modifiedCount > 0;
  }

  /**
   * End & Delete Room
   */
  static async endRoom(roomId: string, hostUserId: string): Promise<boolean> {
    if (!(await this.validateHost(roomId, hostUserId))) return false;
    return this.deleteRoomInternal(roomId);
  }

  private static async deleteRoomInternal(roomId: string): Promise<boolean> {
    const roomsColl = getRoomsCollection();
    const membersColl = getRoomMembersCollection();
    const invitesColl = getInvitesCollection();

    await roomsColl.deleteOne({ roomId });
    await membersColl.deleteMany({ roomId });
    await invitesColl.deleteMany({ roomId });
    kickedUsersMap.delete(roomId);
    return true;
  }

  /**
   * Invite Link Operations
   */
  static async createInvite(roomId: string): Promise<Invite> {
    const invitesColl = getInvitesCollection();
    const existing = await invitesColl.findOne({ roomId });
    if (existing) return existing;

    const code = cryptoRandomString(6);
    const newInvite: Invite = {
      code,
      roomId,
      isDisabled: false,
      createdAt: new Date(),
    };
    await invitesColl.insertOne(newInvite);
    return newInvite;
  }

  static async regenerateInvite(roomId: string, hostUserId: string): Promise<Invite | null> {
    if (!(await this.validateHost(roomId, hostUserId))) return null;
    const invitesColl = getInvitesCollection();
    await invitesColl.deleteMany({ roomId });
    return this.createInvite(roomId);
  }

  static async toggleInviteDisabled(roomId: string, hostUserId: string, isDisabled: boolean): Promise<boolean> {
    if (!(await this.validateHost(roomId, hostUserId))) return false;
    const invitesColl = getInvitesCollection();
    const result = await invitesColl.updateMany({ roomId }, { $set: { isDisabled } });
    return result.modifiedCount > 0;
  }

  static async getInviteByCode(code: string): Promise<Invite | null> {
    const invitesColl = getInvitesCollection();
    return invitesColl.findOne({ code });
  }

  /**
   * 30-Second Reconnection Grace Period Timer Management
   */
  static scheduleGraceDisconnect(socketId: string, onExpire: () => void, graceMs: number = 30000) {
    this.cancelGraceDisconnect(socketId);
    const timer = setTimeout(() => {
      graceTimersMap.delete(socketId);
      onExpire();
    }, graceMs);
    graceTimersMap.set(socketId, timer);
  }

  static cancelGraceDisconnect(socketId: string) {
    const existingTimer = graceTimersMap.get(socketId);
    if (existingTimer) {
      clearTimeout(existingTimer);
      graceTimersMap.delete(socketId);
    }
  }
}
