import express from 'express';
import { body } from 'express-validator';
import {
  getChatMessages,
  sendMessage,
  sendImageMessage,
  getUserChats,
  markMessagesAsRead,
  deleteMessage,
  clearChat,
  addReaction,
  removeReaction,
} from '../controllers/messageController.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { upload } from '../middleware/upload.js';

const router = express.Router();

// Validation rules
const sendMessageValidation = [
  body('receiverId').notEmpty().withMessage('Receiver ID is required'),
  body('content').trim().notEmpty().withMessage('Message content is required'),
];

// Routes
router.get('/chats', protect, getUserChats);
router.get('/:chatId', protect, getChatMessages);
router.post('/', protect, sendMessageValidation, validate, sendMessage);
router.post('/image', protect, upload.single('image'), sendImageMessage);
router.put('/:chatId/read', protect, markMessagesAsRead);
router.post('/:id/react', protect, addReaction);
router.delete('/:id/react', protect, removeReaction);
router.delete('/:id', protect, deleteMessage);
router.delete('/:chatId/clear', protect, clearChat);

export default router;
