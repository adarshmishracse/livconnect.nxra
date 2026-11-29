import { Router } from 'express';
import { authenticate, requireOrg, requireRole } from '../../middleware/auth.middleware';
import { OWNER_PANEL_ROLES } from '../../utils/access';
import dashboard from './dashboard';
import libraries from './libraries';
import space from './space';
import people from './people';
import money from './money';
import reports from './reports';
import comms from './comms';

// Owner panel API (O1–O13): every query is scoped to the caller's organization.
const router = Router();
router.use(authenticate, requireRole(...OWNER_PANEL_ROLES), requireOrg);
router.use(dashboard);
router.use(libraries);
router.use(space);
router.use(people);
router.use(money);
router.use(reports);
router.use(comms);

export default router;
