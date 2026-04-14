const userService = require('../services/user.service');
const asyncHandler = require('../utils/asyncHandler');

const VALID_ROLES = ['user', 'admin'];

const getAllUsers = asyncHandler(async (_req, res) => {
  const users = await userService.findAll();
  res.json({ users, total: users.length });
});

const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;

  if (!VALID_ROLES.includes(role)) {
    return res.status(400).json({ error: `Role must be one of: ${VALID_ROLES.join(', ')}` });
  }

  const user = await userService.updateRole(id, role);
  if (!user) return res.status(404).json({ error: 'User not found' });

  res.json({ user });
});

module.exports = { getAllUsers, updateUserRole };
