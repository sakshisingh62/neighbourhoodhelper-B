import Message from '../models/Message.js';
import User from '../models/User.js';
import { notifyNewMessage } from '../utils/notifications.js';

// @desc    Get chat messages
// @route   GET /api/messages/:chatId
// @access  Private
export const getChatMessages = async (req, res) => {
  try {
    const { chatId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    const messages = await Message.find({ chatId })
      .populate('senderId', 'name avatar')
      .populate('receiverId', 'name avatar')
      .sort({ createdAt: -1 })
      .limit(limit * 1)
      .skip((page - 1) * limit);

    const count = await Message.countDocuments({ chatId });

    res.json({
      messages: messages.reverse(), // Reverse to show oldest first
      totalPages: Math.ceil(count / limit),
      currentPage: page,
      total: count,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Send message with image
// @route   POST /api/messages/image
// @access  Private
export const sendImageMessage = async (req, res) => {
  try {
    const { receiverId, content } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: 'No image file uploaded' });
    }

    // Create chat ID (sorted IDs for consistency)
    const ids = [req.user._id.toString(), receiverId].sort();
    const chatId = `${ids[0]}_${ids[1]}`;

    const imageUrl = `/uploads/avatars/${req.file.filename}`;

    const message = await Message.create({
      chatId,
      senderId: req.user._id,
      receiverId,
      content: content || '',
      messageType: 'image',
      attachments: [{
        url: imageUrl,
        filename: req.file.originalname,
        fileType: req.file.mimetype,
      }],
    });

    console.log('MessageController: created image message', {
      messageId: message._id.toString(),
      chatId,
      senderId: req.user._id.toString(),
      receiverId,
    });

    const populatedMessage = await Message.findById(message._id)
      .populate('senderId', 'name avatar')
      .populate('receiverId', 'name avatar');

    // Create notification for receiver
    await notifyNewMessage(receiverId, req.user._id, req.user.name);

    res.status(201).json(populatedMessage);
  } catch (error) {
    console.error('Send image message error:', error);
    res.status(400).json({ message: error.message });
  }
};

// @desc    Send message
// @route   POST /api/messages
// @access  Private
export const sendMessage = async (req, res) => {
  try {
    const { receiverId, content, messageType = 'text', attachments } = req.body;

    // Create chat ID (sorted IDs for consistency)
    const ids = [req.user._id.toString(), receiverId].sort();
    const chatId = `${ids[0]}_${ids[1]}`;

    const message = await Message.create({
      chatId,
      senderId: req.user._id,
      receiverId,
      content,
      messageType,
      attachments,
    });

    console.log('MessageController: created message', {
      messageId: message._id.toString(),
      chatId,
      senderId: req.user._id.toString(),
      receiverId,
    });

    const populatedMessage = await Message.findById(message._id)
      .populate('senderId', 'name avatar')
      .populate('receiverId', 'name avatar');

    // Create notification for receiver
    await notifyNewMessage(receiverId, req.user._id, req.user.name);

    res.status(201).json(populatedMessage);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get user's chats
// @route   GET /api/messages/chats
// @access  Private
export const getUserChats = async (req, res) => {
  try {
    const userId = req.user._id.toString();

    // Get all unique chat IDs for this user
    const messages = await Message.aggregate([
      {
        $match: {
          $or: [
            { senderId: req.user._id },
            { receiverId: req.user._id }
          ]
        }
      },
      {
        $sort: { createdAt: -1 }
      },
      {
        $group: {
          _id: '$chatId',
          lastMessage: { $first: '$$ROOT' },
          unreadCount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$receiverId', req.user._id] },
                    { $eq: ['$read', false] }
                  ]
                },
                1,
                0
              ]
            }
          }
        }
      },
      {
        $sort: { 'lastMessage.createdAt': -1 }
      }
    ]);

    // Populate user details
    const chats = await Promise.all(
      messages.map(async (chat) => {
        const lastMessage = await Message.findById(chat.lastMessage._id)
          .populate('senderId', 'name avatar')
          .populate('receiverId', 'name avatar');

        // Determine the other user in the chat
        const otherUserId = 
          lastMessage.senderId._id.toString() === userId
            ? lastMessage.receiverId._id
            : lastMessage.senderId._id;

        const otherUser = await User.findById(otherUserId).select('name avatar reputation trustBadge');

        return {
          chatId: chat._id,
          otherUser,
          lastMessage,
          unreadCount: chat.unreadCount,
        };
      })
    );

    res.json(chats);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Mark messages as read
// @route   PUT /api/messages/:chatId/read
// @access  Private
export const markMessagesAsRead = async (req, res) => {
  try {
    const { chatId } = req.params;

    // Find one message to get the sender ID
    const sampleMessage = await Message.findOne({
      chatId,
      receiverId: req.user._id,
      read: false,
    });

    await Message.updateMany(
      {
        chatId,
        receiverId: req.user._id,
        read: false,
      },
      {
        $set: { read: true, readAt: new Date() },
      }
    );

    res.json({ 
      message: 'Messages marked as read',
      chatId,
      senderId: sampleMessage?.senderId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Delete message
// @route   DELETE /api/messages/:id
// @access  Private
export const deleteMessage = async (req, res) => {
  try {
    const message = await Message.findById(req.params.id);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user is the sender
    if (message.senderId.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Not authorized to delete this message' });
    }

    await message.deleteOne();

    res.json({ message: 'Message deleted' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Clear all messages in a chat
export const clearChat = async (req, res) => {
  try {
    const { chatId } = req.params;
    const userId = req.user._id;

    // Parse chatId to get both user IDs
    const userIds = chatId.split('_');
    
    // Check if current user is part of this chat
    if (!userIds.includes(userId.toString())) {
      return res.status(403).json({ message: 'Not authorized to clear this chat' });
    }

    // Get the other user's ID
    const otherUserId = userIds.find(id => id !== userId.toString());

    // Delete all messages in this chat
    const result = await Message.deleteMany({
      $or: [
        { senderId: userId, receiverId: otherUserId },
        { senderId: otherUserId, receiverId: userId }
      ]
    });

    res.json({ 
      message: 'Chat cleared successfully',
      deletedCount: result.deletedCount 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add reaction to message
// @route   POST /api/messages/:id/react
// @access  Private
export const addReaction = async (req, res) => {
  try {
    const { id } = req.params;
    const { emoji } = req.body;
    const userId = req.user._id;

    if (!emoji) {
      return res.status(400).json({ message: 'Emoji is required' });
    }

    const message = await Message.findById(id);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Check if user already reacted
    const existingReaction = message.reactions.find(
      r => r.userId.toString() === userId.toString()
    );

    if (existingReaction) {
      // Update existing reaction
      existingReaction.emoji = emoji;
      existingReaction.createdAt = new Date();
    } else {
      // Add new reaction
      message.reactions.push({
        userId,
        emoji,
      });
    }

    await message.save();
    
    // Populate the reactions with user info
    await message.populate('reactions.userId', 'name avatar');

    res.json(message);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Remove reaction from message
// @route   DELETE /api/messages/:id/react
// @access  Private
export const removeReaction = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user._id;

    const message = await Message.findById(id);

    if (!message) {
      return res.status(404).json({ message: 'Message not found' });
    }

    // Remove user's reaction
    message.reactions = message.reactions.filter(
      r => r.userId.toString() !== userId.toString()
    );

    await message.save();
    await message.populate('reactions.userId', 'name avatar');

    res.json(message);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
