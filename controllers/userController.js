import User from '../models/User.js';
import Post from '../models/Post.js';
import Rating from '../models/Rating.js';
import fs from 'fs';
import path from 'path';

// @desc    Get user profile
// @route   GET /api/users/:id OR /api/users/profile
// @access  Public for :id, Private for /profile
export const getUserProfile = async (req, res) => {
  try {
    // If route is /profile, use authenticated user's ID
    const userId = req.params.id === 'profile' || !req.params.id 
      ? req.user._id 
      : req.params.id;

    const user = await User.findById(userId).select('-password');

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Get user's posts count
    const postsCount = await Post.countDocuments({ userId: user._id });

    // Get recent posts
    const recentPosts = await Post.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      user,
      postsCount,
      recentPosts,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Update user profile
// @route   PUT /api/users/:id OR /api/users/profile
// @access  Private
export const updateUserProfile = async (req, res) => {
  try {
    // If route is /profile or /password, use authenticated user's ID
    const userId = req.params.id === 'profile' || req.params.id === 'password' || !req.params.id
      ? req.user._id
      : req.params.id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // Check if user is updating their own profile
    if (user._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to update this profile' });
    }

    // Handle password update separately
    if (req.params.id === 'password') {
      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: 'Please provide current and new password' });
      }

      // Verify current password
      const isMatch = await user.comparePassword(currentPassword);
      if (!isMatch) {
        return res.status(401).json({ message: 'Current password is incorrect' });
      }

      user.password = newPassword;
      await user.save();

      return res.json({ message: 'Password updated successfully' });
    }

    // Regular profile update
    const { name, bio, location, avatar, role, preferences } = req.body;

    if (name) user.name = name;
    if (bio !== undefined) user.bio = bio;
    if (location) user.location = location;
    if (avatar) user.avatar = avatar;
    if (role) user.role = role;
    if (preferences) user.preferences = { ...user.preferences, ...preferences };

    await user.save();

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      avatar: user.avatar,
      bio: user.bio,
      location: user.location,
      role: user.role,
      reputation: user.reputation,
      verified: user.verified,
      trustBadge: user.trustBadge,
      preferences: user.preferences,
    });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get user stats
// @route   GET /api/users/:id/stats
// @access  Public
export const getUserStats = async (req, res) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const totalPosts = await Post.countDocuments({ userId: user._id });
    const activePosts = await Post.countDocuments({ 
      userId: user._id, 
      status: 'active' 
    });
    const completedPosts = await Post.countDocuments({ 
      userId: user._id, 
      status: 'completed' 
    });
    const helpedOthers = await Post.countDocuments({ 
      helpedBy: user._id, 
      status: 'completed' 
    });

    res.json({
      totalPosts,
      activePosts,
      completedPosts,
      helpedOthers,
      reputation: user.reputation,
      averageRating: user.averageRating,
      completedHelps: user.completedHelps,
      trustBadge: user.trustBadge,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Search users
// @route   GET /api/users/search
// @access  Public
export const searchUsers = async (req, res) => {
  try {
    const { query, campus, limit = 10 } = req.query;

    const searchQuery = {};

    if (query) {
      searchQuery.$or = [
        { name: { $regex: query, $options: 'i' } },
        { bio: { $regex: query, $options: 'i' } },
      ];
    }

    if (campus) {
      searchQuery['location.campus'] = campus;
    }

    const users = await User.find(searchQuery)
      .select('name avatar reputation trustBadge location role')
      .limit(parseInt(limit));

    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Upload avatar
// @route   PUT /api/users/avatar
// @access  Private
export const uploadAvatar = async (req, res) => {
  try {
    console.log('Upload avatar request received');
    console.log('User from token:', req.user);
    console.log('File:', req.file);

    if (!req.file) {
      return res.status(400).json({ message: 'No file uploaded' });
    }

    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: 'Not authenticated' });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    console.log('Current avatar:', user.avatar);

    // Delete old avatar if it exists and is not the default
    if (user.avatar && !user.avatar.includes('placeholder')) {
      const oldAvatarPath = path.join(process.cwd(), user.avatar.replace(/^\//, ''));
      console.log('Deleting old avatar:', oldAvatarPath);
      if (fs.existsSync(oldAvatarPath)) {
        fs.unlinkSync(oldAvatarPath);
      }
    }

    // Update user avatar with the new file path
    user.avatar = `/uploads/avatars/${req.file.filename}`;
    await user.save();

    console.log('New avatar saved:', user.avatar);

    res.json({
      message: 'Avatar uploaded successfully',
      avatar: user.avatar,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
      },
    });
  } catch (error) {
    console.error('Upload error:', error);
    // Delete uploaded file if there's an error
    if (req.file) {
      const filePath = path.join(process.cwd(), 'uploads/avatars', req.file.filename);
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }
    res.status(500).json({ message: error.message });
  }
};

// @desc    Disconnect Google account
// @route   PUT /api/users/disconnect-google
// @access  Private
export const disconnectGoogle = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (!user.googleId) {
      return res.status(400).json({ message: 'No Google account connected' });
    }

    // Check if user has a password set (can still login)
    if (!user.password) {
      return res.status(400).json({ 
        message: 'Cannot disconnect Google account. Please set a password first to ensure you can still login.' 
      });
    }

    // Remove Google ID
    user.googleId = undefined;
    await user.save();

    res.json({
      message: 'Google account disconnected successfully',
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        avatar: user.avatar,
        googleId: user.googleId,
      },
    });
  } catch (error) {
    console.error('Disconnect Google error:', error);
    res.status(500).json({ message: error.message });
  }
};
