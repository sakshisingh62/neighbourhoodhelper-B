import express from 'express';
import { body } from 'express-validator';
import {
  getPosts,
  getPostById,
  createPost,
  updatePost,
  deletePost,
  expressInterest,
  assignHelper,
  getUserPosts,
} from '../controllers/postController.js';
import { protect, optionalAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = express.Router();

// Validation rules
const createPostValidation = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('type').isIn(['help', 'offer', 'need']).withMessage('Type must be help, offer or need'),
  body('category')
    .isIn([
      'general',
      'moving',
      'repairs',
      'shopping',
      'tutoring',
      'technology',
      'gardening',
      'pets',
      'food',
      'tools',
      'notes',
      'transport',
      'errands',
      'sports',
      'books',
      'other',
    ])
    .withMessage('Invalid category'),
];

// Routes
router.route('/')
  .get(optionalAuth, getPosts)
  .post(protect, createPostValidation, validate, createPost);

router.route('/:id')
  .get(optionalAuth, getPostById)
  .put(protect, updatePost)
  .delete(protect, deletePost);

router.post('/:id/interest', protect, expressInterest);
router.put('/:id/assign', protect, assignHelper);
router.get('/user/:userId', getUserPosts);

export default router;
