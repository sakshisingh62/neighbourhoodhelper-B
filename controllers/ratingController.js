import Rating from '../models/Rating.js';
import User from '../models/User.js';
import Post from '../models/Post.js';
import { notifyRatingReceived, notifyBadgeEarned } from '../utils/notifications.js';

// @desc    Rate a user after completed help
// @route   POST /api/ratings
// @access  Private
export const createRating = async (req, res) => {
  try {
    const { postId, ratedUserId, rating, review, helpful } = req.body;

    // Check if post exists and is completed
    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.status !== 'completed') {
      return res.status(400).json({ message: 'Can only rate completed posts' });
    }

    // Check if user already rated this post
    const existingRating = await Rating.findOne({
      postId,
      raterId: req.user._id,
    });

    if (existingRating) {
      return res.status(400).json({ message: 'You have already rated this post' });
    }

    // Create rating
    const newRating = await Rating.create({
      postId,
      raterId: req.user._id,
      ratedUserId,
      rating,
      review,
      helpful,
    });

    // Update rated user's reputation and average rating
    const ratedUser = await User.findById(ratedUserId);

    if (ratedUser) {
      const previousTrust = ratedUser.trustBadge;

      // Calculate new average rating
      const totalRatings = ratedUser.totalRatings + 1;
      const newAverage =
        (ratedUser.averageRating * ratedUser.totalRatings + rating) / totalRatings;

      ratedUser.totalRatings = totalRatings;
      ratedUser.averageRating = newAverage;

      // Update reputation based on rating
      const reputationChange = rating >= 4 ? 10 : rating >= 3 ? 5 : 0;
      ratedUser.reputation += reputationChange;

      // Update trust badge
      ratedUser.updateTrustBadge();

      const newTrust = ratedUser.trustBadge;

      await ratedUser.save();

      // Notify user of rating
      await notifyRatingReceived(ratedUserId, rating, req.user.name);

      // Notify if badge upgraded
      if (newTrust !== previousTrust && newTrust !== 'none') {
        await notifyBadgeEarned(ratedUserId, newTrust);
      }
    }

    const populatedRating = await Rating.findById(newRating._id)
      .populate('raterId', 'name avatar')
      .populate('ratedUserId', 'name avatar reputation trustBadge');

    res.status(201).json(populatedRating);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get ratings for a user
// @route   GET /api/ratings/user/:userId
// @access  Public
export const getUserRatings = async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;

    const ratings = await Rating.find({ ratedUserId: req.params.userId })
      .populate('raterId', 'name avatar')
      .populate('postId', 'title type')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Rating.countDocuments({ ratedUserId: req.params.userId });

    res.json({
      ratings,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get rating for a specific post
// @route   GET /api/ratings/post/:postId
// @access  Public
export const getPostRating = async (req, res) => {
  try {
    const rating = await Rating.findOne({ postId: req.params.postId })
      .populate('raterId', 'name avatar')
      .populate('ratedUserId', 'name avatar');

    if (!rating) {
      return res.status(404).json({ message: 'No rating found for this post' });
    }

    res.json(rating);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
