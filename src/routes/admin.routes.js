const { Router } = require('express');
const adminController = require('../controllers/admin.controller');
const { authenticate } = require('../middleware/auth');
const { authorize }    = require('../middleware/authorize');

const router = Router();

router.use(authenticate, authorize('admin'));

router.get ('/',           adminController.getAllUsers);
router.patch('/:id/role', adminController.updateUserRole);

module.exports = router;
