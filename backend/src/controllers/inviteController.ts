import { Request, Response } from 'express';
import { RoomService } from '../services/roomService';

export class InviteController {
  static async createInvite(req: Request, res: Response): Promise<void> {
    try {
      const { roomId } = req.body;
      if (!roomId) {
        res.status(400).json({ success: false, message: 'roomId is required' });
        return;
      }
      const invite = await RoomService.createInvite(roomId);
      res.json({ success: true, code: invite.code, inviteUrl: `/join/${invite.code}` });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to create invite' });
    }
  }

  static async getInvite(req: Request, res: Response): Promise<void> {
    try {
      const code = String(req.params.code);
      const invite = await RoomService.getInviteByCode(code);
      if (!invite) {
        res.status(404).json({ success: false, message: 'Invalid or expired invite code' });
        return;
      }
      const roomData = await RoomService.getRoomById(invite.roomId);
      if (!roomData) {
        res.status(404).json({ success: false, message: 'Room associated with this invite no longer exists' });
        return;
      }
      res.json({ success: true, roomId: invite.roomId, room: roomData.room });
    } catch (error: any) {
      res.status(500).json({ success: false, message: error.message || 'Failed to resolve invite' });
    }
  }
}
