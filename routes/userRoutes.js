import express from 'express';
import {
  getUserProfile,
  updateUserProfile,
  getUserStats,
  searchUsers,
  uploadAvatar,
  disconnectGoogle,
} from '../controllers/userController.js';
import { protect } from '../middleware/auth.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Routes - IMPORTANT: Specific routes before dynamic :id routes!
router.get('/search', searchUsers);

// Avatar upload route
router.put('/avatar', protect, upload.single('avatar'), uploadAvatar);

// Disconnect Google route
router.put('/disconnect-google', protect, disconnectGoogle);

// Profile and password routes (specific routes first)
router.get('/profile', protect, getUserProfile);
router.put('/profile', protect, updateUserProfile);
router.put('/password', protect, updateUserProfile); // Password update route

// Stats route
router.get('/:id/stats', getUserStats);

// Dynamic :id route LAST (catches anything not matched above)
router.get('/:id', getUserProfile);
router.put('/:id', protect, updateUserProfile);

export default router;
