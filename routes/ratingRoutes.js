import express from 'express';
import { body } from 'express-validator';
import {
  createRating,
  getUserRatings,
  getPostRating,
} from '../controllers/ratingController.js';
import { protect } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = express.Router();

// Validation rules
const createRatingValidation = [
  body('postId').notEmpty().withMessage('Post ID is required'),
  body('ratedUserId').notEmpty().withMessage('Rated user ID is required'),
  body('rating')
    .isInt({ min: 1, max: 5 })
    .withMessage('Rating must be between 1 and 5'),
];

// Routes
router.post('/', protect, createRatingValidation, validate, createRating);
router.get('/user/:userId', getUserRatings);
router.get('/post/:postId', getPostRating);

export default router;
