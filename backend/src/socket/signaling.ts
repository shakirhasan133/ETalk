import { Server, Socket } from 'socket.io';
import { RoomService } from '../services/roomService';

export function setupSocketSignaling(io: Server) {
  io.on('connection', (socket: Socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // Track active socket session
    let socketUserId: string | null = null;
    let socketRoomId: string | null = null;

    // Join Room / Reconnect Handler
    socket.on('client:join-room', async (data: { roomId: string; userId: string; displayName: string; passcode?: string }) => {
      try {
        const { roomId, userId, displayName, passcode } = data;
        if (!roomId || !userId || !displayName) return;

        socketUserId = userId;
        socketRoomId = roomId;

        // Cancel any pending 30-second disconnect grace timer for this user
        RoomService.cancelGraceDisconnect(socket.id);

        // Server Validation for Join Permission (Checks Room Lock, Kicked status, Passcode, and Max 7 Capacity)
        const validation = await RoomService.validateJoinRoom({ roomId, userId, displayName, passcode });
        if (!validation.allowed) {
          socket.emit('server:error', { message: validation.reason });
          return;
        }

        // Join Socket.io room channel
        socket.join(roomId);

        // Save or Update member state in MongoDB
        const member = await RoomService.addOrUpdateMember({
          roomId,
          userId,
          displayName,
          socketId: socket.id,
        });

        // Get fresh room details
        const roomData = await RoomService.getRoomById(roomId);
        if (!roomData) return;

        // Notify room members
        socket.to(roomId).emit('server:user-joined', {
          socketId: socket.id,
          userId,
          displayName,
        });

        socket.to(roomId).emit('user:reconnected', {
          userId,
          displayName,
          isMuted: member.isMuted,
        });

        // Broadcast updated room state
        io.to(roomId).emit('server:room-updated', {
          roomId,
          room: roomData.room,
          members: roomData.members,
          participantCount: roomData.members.length,
        });

        io.to(roomId).emit('room:updated', {
          roomId,
          room: roomData.room,
          members: roomData.members,
          participantCount: roomData.members.length,
        });

        console.log(`[Socket] User ${displayName} (${userId}) joined/reconnected to room ${roomId}`);
      } catch (error) {
        console.error('[Socket] Error in client:join-room:', error);
      }
    });

    // Leave Room Handler
    socket.on('client:leave-room', async (data: { roomId: string; userId: string; action?: 'leave' | 'end' }) => {
      try {
        const { roomId, userId, action } = data;
        if (!roomId || !userId) return;

        const isHost = await RoomService.validateHost(roomId, userId);

        if (isHost && action === 'end') {
          // Host explicitly chose "End Room"
          await RoomService.endRoom(roomId, userId);
          io.to(roomId).emit('room:deleted', { reason: 'The host ended the room.' });
          io.to(roomId).emit('server:room-ended', { reason: 'The host ended the room.' });
          io.in(roomId).socketsLeave(roomId);
          return;
        }

        socket.leave(roomId);
        const leaveInfo = await RoomService.removeMemberBySocketId(socket.id);

        if (leaveInfo) {
          // If host left without ending, auto-transfer host to oldest member
          if (leaveInfo.wasHost && leaveInfo.remainingCount > 0) {
            const transferResult = await RoomService.autoTransferHostOnLeave(roomId, userId);
            if (transferResult) {
              io.to(roomId).emit('host:transferred', {
                newHostUserId: transferResult.newHostUserId,
                newHostName: transferResult.newHostName,
              });
            }
          }

          const roomData = await RoomService.getRoomById(roomId);

          socket.to(roomId).emit('server:user-left', {
            socketId: socket.id,
            userId,
          });

          if (roomData) {
            io.to(roomId).emit('server:room-updated', {
              roomId,
              room: roomData.room,
              members: roomData.members,
              participantCount: roomData.members.length,
            });
            io.to(roomId).emit('room:updated', {
              roomId,
              room: roomData.room,
              members: roomData.members,
              participantCount: roomData.members.length,
            });
          }
        }

        console.log(`[Socket] User ${userId} left room ${roomId}`);
      } catch (error) {
        console.error('[Socket] Error in client:leave-room:', error);
      }
    });

    // WebRTC Signaling Relays
    socket.on('client:offer', (data: { targetSocketId: string; callerUserId: string; sdp: any }) => {
      io.to(data.targetSocketId).emit('server:offer', {
        senderSocketId: socket.id,
        senderUserId: data.callerUserId,
        sdp: data.sdp,
      });
    });

    socket.on('client:answer', (data: { targetSocketId: string; responderUserId: string; sdp: any }) => {
      io.to(data.targetSocketId).emit('server:answer', {
        senderSocketId: socket.id,
        senderUserId: data.responderUserId,
        sdp: data.sdp,
      });
    });

    socket.on('client:ice-candidate', (data: { targetSocketId: string; candidate: any }) => {
      io.to(data.targetSocketId).emit('server:ice-candidate', {
        senderSocketId: socket.id,
        candidate: data.candidate,
      });
    });

    // Mute Handler with Force Mute Validation
    socket.on('client:mute', async (data: { roomId: string; userId: string }) => {
      await RoomService.updateMuteStatus(data.roomId, data.userId, true);
      io.to(data.roomId).emit('server:participant-mute-changed', {
        userId: data.userId,
        isMuted: true,
      });
    });

    // Unmute Handler (Validates Force Mute Lock)
    socket.on('client:unmute', async (data: { roomId: string; userId: string }) => {
      const result = await RoomService.updateMuteStatus(data.roomId, data.userId, false);
      if (!result.success && result.isForceMuted) {
        socket.emit('server:error', { message: 'You have been muted by the host.' });
        socket.emit('user:muted', { message: 'You have been muted by the host.' });
        return;
      }

      io.to(data.roomId).emit('server:participant-mute-changed', {
        userId: data.userId,
        isMuted: false,
      });
    });

    // ==========================================
    // SECURE HOST COMMAND EVENT LISTENERS
    // ==========================================

    // 1. Host Command: End Room (host:end-room)
    socket.on('host:end-room', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      if (!(await RoomService.validateHost(roomId, hostUserId))) {
        socket.emit('server:error', { message: 'Unauthorized: Only the room host can end the room.' });
        return;
      }

      await RoomService.endRoom(roomId, hostUserId);
      io.to(roomId).emit('room:deleted', { message: 'The host ended the room.' });
      io.to(roomId).emit('server:room-ended', { reason: 'The host ended the room.' });
      io.in(roomId).socketsLeave(roomId);
      console.log(`[Socket] Host ${hostUserId} ended room ${roomId}`);
    });

    // 2. Host Command: Kick Single User (host:kick-user)
    socket.on('host:kick-user', async (data: { roomId: string; hostUserId: string; targetUserId: string }) => {
      const { roomId, hostUserId, targetUserId } = data;
      const kickResult = await RoomService.kickUser(roomId, hostUserId, targetUserId);

      if (!kickResult.success) {
        socket.emit('server:error', { message: 'Unauthorized or invalid kick request.' });
        return;
      }

      if (kickResult.targetSocketId) {
        io.to(kickResult.targetSocketId).emit('user:kicked', { message: 'You have been removed by the host.' });
        io.to(kickResult.targetSocketId).emit('server:kicked', { reason: 'You have been removed by the host.' });
        const targetSocket = io.sockets.sockets.get(kickResult.targetSocketId);
        if (targetSocket) {
          targetSocket.leave(roomId);
        }
      }

      const roomData = await RoomService.getRoomById(roomId);
      io.to(roomId).emit('server:user-left', { socketId: kickResult.targetSocketId || '', userId: targetUserId });

      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 3. Host Command: Kick All Non-Hosts (host:kick-all)
    socket.on('host:kick-all', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      const kickedSocketIds = await RoomService.kickAllNonHosts(roomId, hostUserId);

      kickedSocketIds.forEach((sId) => {
        io.to(sId).emit('user:kicked', { message: 'You have been removed by the host.' });
        io.to(sId).emit('server:kicked', { reason: 'You have been removed by the host.' });
        const targetSocket = io.sockets.sockets.get(sId);
        if (targetSocket) {
          targetSocket.leave(roomId);
        }
      });

      const roomData = await RoomService.getRoomById(roomId);
      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 4. Host Command: Force Mute Single User (host:mute-user)
    socket.on('host:mute-user', async (data: { roomId: string; hostUserId: string; targetUserId: string }) => {
      const { roomId, hostUserId, targetUserId } = data;
      if (!(await RoomService.validateHost(roomId, hostUserId))) {
        socket.emit('server:error', { message: 'Unauthorized: Only the host can mute users.' });
        return;
      }

      await RoomService.updateMuteStatus(roomId, targetUserId, true, true);
      const roomData = await RoomService.getRoomById(roomId);
      const targetMember = roomData?.members.find((m) => m.userId === targetUserId);

      if (targetMember?.socketId) {
        io.to(targetMember.socketId).emit('user:muted', { message: 'Muted by Host' });
        io.to(targetMember.socketId).emit('server:force-muted', { reason: 'Muted by Host' });
      }

      io.to(roomId).emit('server:participant-mute-changed', { userId: targetUserId, isMuted: true });
      if (roomData) {
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 5. Host Command: Unmute Single User (host:unmute-user)
    socket.on('host:unmute-user', async (data: { roomId: string; hostUserId: string; targetUserId: string }) => {
      const { roomId, hostUserId, targetUserId } = data;
      if (!(await RoomService.validateHost(roomId, hostUserId))) {
        socket.emit('server:error', { message: 'Unauthorized' });
        return;
      }

      await RoomService.updateMuteStatus(roomId, targetUserId, false, true);
      const roomData = await RoomService.getRoomById(roomId);

      io.to(roomId).emit('server:participant-mute-changed', { userId: targetUserId, isMuted: false });
      if (roomData) {
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 6. Host Command: Force Mute All (host:mute-all)
    socket.on('host:mute-all', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      if (!(await RoomService.validateHost(roomId, hostUserId))) {
        socket.emit('server:error', { message: 'Unauthorized' });
        return;
      }

      await RoomService.muteAllNonHosts(roomId, hostUserId, true);
      const roomData = await RoomService.getRoomById(roomId);

      socket.to(roomId).emit('user:muted', { message: 'Muted by Host' });
      socket.to(roomId).emit('server:force-muted', { reason: 'Muted by Host' });

      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 7. Host Command: Unmute All (host:unmute-all)
    socket.on('host:unmute-all', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      if (!(await RoomService.validateHost(roomId, hostUserId))) {
        socket.emit('server:error', { message: 'Unauthorized' });
        return;
      }

      await RoomService.unmuteAllNonHosts(roomId, hostUserId);
      const roomData = await RoomService.getRoomById(roomId);

      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 8. Host Command: Transfer Host (host:transfer-host)
    socket.on('host:transfer-host', async (data: { roomId: string; hostUserId: string; targetUserId: string }) => {
      const { roomId, hostUserId, targetUserId } = data;
      const result = await RoomService.transferHost(roomId, hostUserId, targetUserId);
      if (!result.success) {
        socket.emit('server:error', { message: 'Unauthorized or target member not in room.' });
        return;
      }

      const roomData = await RoomService.getRoomById(roomId);
      io.to(roomId).emit('host:transferred', { newHostUserId: targetUserId, newHostName: result.newHostName });
      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 9. Host Command: Lock Room (host:lock-room)
    socket.on('host:lock-room', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      const success = await RoomService.setRoomLock(roomId, hostUserId, true);
      if (!success) {
        socket.emit('server:error', { message: 'Unauthorized' });
        return;
      }

      const roomData = await RoomService.getRoomById(roomId);
      io.to(roomId).emit('room:locked', { message: 'Room Locked' });
      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 10. Host Command: Unlock Room (host:unlock-room)
    socket.on('host:unlock-room', async (data: { roomId: string; hostUserId: string }) => {
      const { roomId, hostUserId } = data;
      const success = await RoomService.setRoomLock(roomId, hostUserId, false);
      if (!success) {
        socket.emit('server:error', { message: 'Unauthorized' });
        return;
      }

      const roomData = await RoomService.getRoomById(roomId);
      io.to(roomId).emit('room:unlocked', { message: 'Room Unlocked' });
      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // 11. Host Command: Update Room Settings (host:update-room)
    socket.on('host:update-room', async (data: { roomId: string; hostUserId: string; title?: string; language?: string; description?: string; maxParticipants?: number }) => {
      const { roomId, hostUserId, title, language, description, maxParticipants } = data;
      const success = await RoomService.updateRoomSettings(roomId, hostUserId, { title, language, description, maxParticipants });
      if (!success) {
        socket.emit('server:error', { message: 'Unauthorized or invalid settings.' });
        return;
      }

      const roomData = await RoomService.getRoomById(roomId);
      if (roomData) {
        io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
        io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
      }
    });

    // Handle Socket Disconnect with 30-Second Grace Period Timer
    socket.on('disconnect', async () => {
      console.log(`[Socket] Client disconnected: ${socket.id}`);
      const socketId = socket.id;

      // Schedule 30-second grace timer before cleanup
      RoomService.scheduleGraceDisconnect(socketId, async () => {
        const leaveInfo = await RoomService.removeMemberBySocketId(socketId);
        if (leaveInfo) {
          const { roomId, userId, wasHost, remainingCount } = leaveInfo;

          if (wasHost && remainingCount > 0) {
            const transferResult = await RoomService.autoTransferHostOnLeave(roomId, userId);
            if (transferResult) {
              io.to(roomId).emit('host:transferred', {
                newHostUserId: transferResult.newHostUserId,
                newHostName: transferResult.newHostName,
              });
            }
          }

          const roomData = await RoomService.getRoomById(roomId);
          io.to(roomId).emit('server:user-left', { socketId, userId });

          if (roomData) {
            io.to(roomId).emit('server:room-updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
            io.to(roomId).emit('room:updated', { roomId, room: roomData.room, members: roomData.members, participantCount: roomData.members.length });
          }
        }
      }, 30000);
    });
  });
}
