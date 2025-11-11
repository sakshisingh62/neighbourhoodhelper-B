import Notification from '../models/Notification.js';

export const createNotification = async (userId, type, title, content, relatedId = null, relatedModel = null, actionUrl = null) => {
  try {
    const notification = await Notification.create({
      userId,
      type,
      title,
      content,
      relatedId,
      relatedModel,
      actionUrl,
    });

    return notification;
  } catch (error) {
    console.error('Error creating notification:', error);
    return null;
  }
};

export const notifyNewMessage = async (receiverId, senderId, senderName) => {
  return createNotification(
    receiverId,
    'new_message',
    'New Message',
    `${senderName} sent you a message`,
    senderId,
    'User',
    `/chat?userId=${senderId}`
  );
};

export const notifyPostInterest = async (postOwnerId, interestedUserId, interestedUserName, postId) => {
  return createNotification(
    postOwnerId,
    'post_interest',
    'Someone is interested in your post',
    `${interestedUserName} is interested in helping you`,
    postId,
    'Post',
    `/posts/${postId}`
  );
};

export const notifyPostCompleted = async (userId, postId, postTitle) => {
  return createNotification(
    userId,
    'post_completed',
    'Help Completed',
    `Your post "${postTitle}" has been marked as completed`,
    postId,
    'Post',
    `/posts/${postId}`
  );
};

export const notifyRatingReceived = async (userId, rating, reviewerName) => {
  return createNotification(
    userId,
    'rating_received',
    'New Rating',
    `${reviewerName} gave you a ${rating}-star rating`,
    userId,
    'User',
    `/profile/${userId}`
  );
};

export const notifyBadgeEarned = async (userId, badgeType) => {
  return createNotification(
    userId,
    'badge_earned',
    'New Badge Earned!',
    `Congratulations! You've earned a ${badgeType} trust badge`,
    userId,
    'User',
    `/profile/${userId}`
  );
};

export const notifyPostExpiring = async (userId, postId, postTitle) => {
  return createNotification(
    userId,
    'post_expiring',
    'Post Expiring Soon',
    `Your post "${postTitle}" will expire in 24 hours`,
    postId,
    'Post',
    `/posts/${postId}`
  );
};
