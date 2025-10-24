import mongoose from 'mongoose';

const postSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Please provide a title'],
      trim: true,
      maxlength: [100, 'Title cannot exceed 100 characters'],
    },
    description: {
      type: String,
      required: [true, 'Please provide a description'],
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
    },
    type: {
      type: String,
      enum: ['help', 'offer', 'need'],
      required: true,
    },
    category: {
      type: String,
      enum: [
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
      ],
      required: true,
    },
    status: {
      type: String,
      enum: ['active', 'in-progress', 'completed', 'expired', 'cancelled'],
      default: 'active',
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    location: {
      campus: String,
      building: String,
      area: String,
      coordinates: {
        lat: Number,
        lng: Number,
      },
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
    images: [
      {
        type: String,
      },
    ],
    expiresAt: {
      type: Date,
    },
    urgency: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    helpedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    completedAt: {
      type: Date,
    },
    viewsCount: {
      type: Number,
      default: 0,
    },
    interestedUsers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Index for better search performance
postSchema.index({ title: 'text', description: 'text', tags: 'text' });
postSchema.index({ category: 1, status: 1 });
postSchema.index({ userId: 1 });
postSchema.index({ createdAt: -1 });

// Auto-expire posts
postSchema.pre('save', function (next) {
  if (!this.expiresAt && this.isNew) {
    // Set default expiration to 7 days
    this.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  }
  next();
});

const Post = mongoose.model('Post', postSchema);

export default Post;
