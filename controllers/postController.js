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
      helpedBy,
    } = req.body;

    // Store the old status before updating
    const oldStatus = post.status;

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
    if (helpedBy) post.helpedBy = helpedBy;

    // If marking as completed (check against old status)
    if (status === 'completed' && oldStatus !== 'completed') {
      console.log(`🎉 Marking post ${post._id} as completed`);
      console.log(`   Helper ID: ${post.helpedBy}`);
      
      post.completedAt = new Date();

      // Update helper's stats if exists (without transaction - standalone MongoDB)
      let updatedHelper = null;
      if (post.helpedBy) {
        const helperId = post.helpedBy;
        console.log(`   💰 Awarding points to helper: ${helperId}`);

        try {
          // Increment completedHelps and reputation
          updatedHelper = await User.findByIdAndUpdate(
            helperId,
            { $inc: { completedHelps: 1, reputation: 5 } },
            { new: true }
          );

          if (updatedHelper) {
            console.log(`   ✅ Helper updated: ${updatedHelper.name} - Reputation: ${updatedHelper.reputation}, Completed: ${updatedHelper.completedHelps}`);
            
            // Recalculate trust badge based on new reputation (in-memory)
            updatedHelper.updateTrustBadge();

            // Persist badge change if needed
            if (updatedHelper.trustBadge) {
              await User.findByIdAndUpdate(
                helperId,
                { $set: { trustBadge: updatedHelper.trustBadge } }
              );
            }
          }
        } catch (helperUpdateErr) {
          console.error('Error updating helper stats:', helperUpdateErr);
          // Continue even if helper update fails
        }
      }

      // Notify post owner after helper update
      await notifyPostCompleted(post.userId, post._id, post.title);

      // Emit socket event so connected clients can refresh user info in real-time
      try {
        const io = req.app.get('io');
        if (io && updatedHelper) {
          // Send minimal updated user info to the specific helper user
          const helperSocketId = global.userSockets?.get(updatedHelper._id.toString());
          
          const updatePayload = {
            _id: updatedHelper._id,
            completedHelps: updatedHelper.completedHelps,
            reputation: updatedHelper.reputation,
            trustBadge: updatedHelper.trustBadge,
            averageRating: updatedHelper.averageRating,
            totalRatings: updatedHelper.totalRatings,
          };
          
          if (helperSocketId) {
            // Emit to specific user socket if online
            io.to(helperSocketId).emit('user:updated', updatePayload);
            console.log(`✅ Emitted user:updated to helper ${updatedHelper._id}`);
          } else {
            // Fallback: broadcast to all (user's other tabs/devices might be listening)
            io.emit('user:updated', updatePayload);
            console.log(`📢 Broadcasted user:updated for helper ${updatedHelper._id} (not connected)`);
          }
        }
      } catch (emitErr) {
        console.error('Failed to emit user:updated event', emitErr);
      }
    }

    await post.save();

    const updatedPost = await Post.findById(post._id)
      .populate('userId', 'name avatar reputation trustBadge')
      .populate('helpedBy', 'name avatar reputation trustBadge')
      .populate('interestedUsers', 'name avatar email');

    // If helper was just assigned, notify them
    if (helpedBy && req.body.helpedBy) {
      try {
        const { createNotification } = await import('../utils/notifications.js');
        await createNotification(
          helpedBy,
          'helper_assigned',
          'You were assigned as helper! 🎉',
          `You have been assigned to help with: "${post.title}"`,
          post._id,
          'Post',
          `/posts/${post._id}`
        );
        console.log(`📢 Notified user ${helpedBy} about helper assignment`);
      } catch (notifErr) {
        console.error('Failed to create helper assignment notification', notifErr);
      }
    }

    // Emit post update so clients can refresh lists in real-time
    try {
      const io = req.app.get('io');
      if (io && updatedPost) {
        io.emit('post:updated', updatedPost);
      }
    } catch (emitErr) {
      console.error('Failed to emit post:updated', emitErr);
    }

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
