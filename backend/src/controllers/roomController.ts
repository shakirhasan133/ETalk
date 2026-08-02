import { Request, Response } from 'express';
import { z } from 'zod';
import { RoomService } from '../services/roomService';

const createRoomSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters long').max(60),
  language: z.string().min(2, 'Language is required'),
  description: z.string().max(250).optional(),
  isPrivate: z.boolean(),
  passcode: z.string().optional(),
  hostUserId: z.string().min(1, 'Host user ID is required'),
  hostName: z.string().min(1, 'Host name is required'),
});

const joinRoomSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
  displayName: z.string().min(1, 'Display name is required'),
  passcode: z.string().optional(),
});

export class RoomController {
  static async getRooms(req: Request, res: Response): Promise<void> {
    try {
      const { language, search } = req.query;
      const rooms = await RoomService.getPublicRooms(
        language as string | undefined,
        search as string | undefined
      );
      res.json({ success: true, rooms });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to fetch rooms' });
    }
  }

  static async createRoom(req: Request, res: Response): Promise<void> {
    try {
      const parsed = createRoomSchema.parse(req.body);
      const room = await RoomService.createRoom(parsed);
      res.status(201).json({ success: true, room });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, errors: error.issues });
        return;
      }
      res.status(500).json({ success: false, message: error.message || 'Failed to create room' });
    }
  }

  static async getRoom(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const data = await RoomService.getRoomById(id);
      if (!data) {
        res.status(404).json({ success: false, message: 'Room not found' });
        return;
      }
      res.json({ success: true, room: data.room, members: data.members, participantCount: data.participantCount });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to fetch room' });
    }
  }

  static async joinRoom(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const parsed = joinRoomSchema.parse(req.body);
      const result = await RoomService.validateJoinRoom({
        roomId: id,
        userId: parsed.userId,
        displayName: parsed.displayName,
        passcode: parsed.passcode,
      });

      if (!result.allowed) {
        res.status(400).json({ success: false, message: result.reason });
        return;
      }

      res.json({ success: true, room: result.room });
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        res.status(400).json({ success: false, errors: error.issues });
        return;
      }
      res.status(500).json({ success: false, message: error.message || 'Failed to join room' });
    }
  }

  static async leaveRoom(req: Request, res: Response): Promise<void> {
    try {
      const id = String(req.params.id);
      const { userId } = req.body;
      if (!userId) {
        res.status(400).json({ success: false, message: 'userId is required' });
        return;
      }
      const remainingCount = await RoomService.removeMember(id, userId);
      res.json({ success: true, remainingCount });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to leave room' });
    }
  }
}
