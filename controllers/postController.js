import Post from '../models/Post.js';
import User from '../models/User.js';
import { notifyPostInterest, notifyPostCompleted } from '../utils/notifications.js';

// @desc    Get all posts with filters
// @route   GET /api/posts
// @access  Public
export const getPosts = async (req, res) => {
  try {
    const {
      type,
      category,
      status = 'active',
      search,
      campus,
      urgency,
      page = 1,
      limit = 20,
      sortBy = 'createdAt',
      order = 'desc',
    } = req.query;

    // Build query
    const query = {};

    if (type) query.type = type;
    if (category) query.category = category;
    if (status) query.status = status;
    if (campus) query['location.campus'] = campus;
    if (urgency) query.urgency = urgency;

    // Text search
    if (search) {
      query.$text = { $search: search };
    }

    // Filter out expired posts
    query.$or = [
      { expiresAt: { $gt: new Date() } },
      { expiresAt: null },
    ];

    const posts = await Post.find(query)
      .populate('userId', 'name avatar reputation trustBadge location')
      .sort({ [sortBy]: order === 'desc' ? -1 : 1 })
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .exec();

    const count = await Post.countDocuments(query);

    res.json({
      posts,
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single post
// @route   GET /api/posts/:id
// @access  Public
export const getPostById = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id)
      .populate('userId', 'name avatar reputation trustBadge location bio')
      .populate('helpedBy', 'name avatar reputation trustBadge')
      .populate('interestedUsers', 'name avatar reputation');

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Increment view count
    post.viewsCount += 1;
    await post.save();

    res.json(post);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create new post
// @route   POST /api/posts
// @access  Private
export const createPost = async (req, res) => {
  try {
    const {
      title,
      description,
      type,
      category,
      location,
      tags,
      images,
      expiresAt,
      urgency,
    } = req.body;

    const post = await Post.create({
      title,
      description,
      type,
      category,
      location,
      tags,
      images,
      expiresAt,
      urgency,
      userId: req.user._id,
    });

    const populatedPost = await Post.findById(post._id).populate(
      'userId',
      'name avatar reputation trustBadge'
    );

    res.status(201).json(populatedPost);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update post
// @route   PUT /api/posts/:id
// @access  Private
export const updatePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check ownership
    if (post.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this post' });
    }

    const {
      title,
      description,
      category,
      location,
      tags,
      images,
      status,
      urgency,
      expiresAt,
    } = req.body;

    // Update fields
    if (title) post.title = title;
    if (description) post.description = description;
    if (category) post.category = category;
    if (location) post.location = location;
    if (tags) post.tags = tags;
    if (images) post.images = images;
    if (status) post.status = status;
    if (urgency) post.urgency = urgency;
    if (expiresAt) post.expiresAt = expiresAt;

    // If marking as completed
    if (status === 'completed' && post.status !== 'completed') {
      post.completedAt = new Date();
      
      // Notify post owner
      await notifyPostCompleted(post.userId, post._id, post.title);
      
      // Update helper's stats if exists
      if (post.helpedBy) {
        const helper = await User.findById(post.helpedBy);
        if (helper) {
          helper.completedHelps += 1;
          helper.reputation += 5; // Award 5 points for completing help
          helper.updateTrustBadge();
          await helper.save();
        }
      }
    }

    await post.save();

    const updatedPost = await Post.findById(post._id).populate(
      'userId',
      'name avatar reputation trustBadge'
    );

    res.json(updatedPost);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Delete post
// @route   DELETE /api/posts/:id
// @access  Private
export const deletePost = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check ownership
    if (post.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this post' });
    }

    await post.deleteOne();

    res.json({ message: 'Post removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Express interest in helping
// @route   POST /api/posts/:id/interest
// @access  Private
export const expressInterest = async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if already interested
    if (post.interestedUsers.includes(req.user._id)) {
      return res.status(400).json({ message: 'Already expressed interest' });
    }

    // Add to interested users
    post.interestedUsers.push(req.user._id);
    await post.save();

    // Notify post owner
    const postOwner = await User.findById(post.userId);
    if (postOwner) {
      await notifyPostInterest(
        post.userId,
        req.user._id,
        req.user.name,
        post._id
      );
    }

    res.json({ message: 'Interest expressed successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Assign helper to post
// @route   PUT /api/posts/:id/assign
// @access  Private
export const assignHelper = async (req, res) => {
  try {
    const { helperId } = req.body;
    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check ownership
    if (post.userId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized' });
    }

    post.helpedBy = helperId;
    post.status = 'in-progress';
    await post.save();

    res.json({ message: 'Helper assigned successfully' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get user's posts
// @route   GET /api/posts/user/:userId
// @access  Public
export const getUserPosts = async (req, res) => {
  try {
    const posts = await Post.find({ userId: req.params.userId })
      .sort({ createdAt: -1 })
      .populate('userId', 'name avatar reputation');

    res.json(posts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
