import { Router } from 'express';
import { InviteController } from '../controllers/inviteController';

const router = Router();

router.post('/', InviteController.createInvite);
router.get('/:code', InviteController.getInvite);

export default router;
