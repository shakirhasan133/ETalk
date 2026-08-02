import { Router } from 'express';
import { RoomController } from '../controllers/roomController';

const router = Router();

router.get('/', RoomController.getRooms);
router.post('/', RoomController.createRoom);
router.get('/:id', RoomController.getRoom);
router.post('/:id/join', RoomController.joinRoom);
router.post('/:id/leave', RoomController.leaveRoom);

export default router;
