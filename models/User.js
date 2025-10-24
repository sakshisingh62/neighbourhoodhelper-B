import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Please provide a name'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Please provide an email'],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    avatar: {
      type: String,
      default: 'https://via.placeholder.com/150',
    },
    location: {
      campus: String,
      building: String,
      room: String,
      coordinates: {
        lat: Number,
        lng: Number,
      },
    },
    role: {
      type: String,
      enum: ['student', 'resident', 'staff', 'other'],
      default: 'student',
    },
    reputation: {
      type: Number,
      default: 0,
    },
    verified: {
      type: Boolean,
      default: false,
    },
    trustBadge: {
      type: String,
      enum: ['none', 'bronze', 'silver', 'gold'],
      default: 'none',
    },
    bio: {
      type: String,
      maxlength: 500,
    },
    googleId: {
      type: String,
      sparse: true,
    },
    authProvider: {
      type: String,
      enum: ['local', 'google'],
      default: 'local',
    },
    completedHelps: {
      type: Number,
      default: 0,
    },
    totalRatings: {
      type: Number,
      default: 0,
    },
    averageRating: {
      type: Number,
      default: 0,
    },
    preferences: {
      notifications: {
        type: Boolean,
        default: true,
      },
      darkMode: {
        type: Boolean,
        default: false,
      },
    },
  },
  {
    timestamps: true,
  }
);

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    return next();
  }

  // Only hash if password exists (not for Google OAuth users)
  if (this.password) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }

  next();
});

// Method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  if (!this.password) {
    return false;
  }
  return await bcrypt.compare(candidatePassword, this.password);
};

// Update trust badge based on reputation
userSchema.methods.updateTrustBadge = function () {
  if (this.reputation >= 100) {
    this.trustBadge = 'gold';
  } else if (this.reputation >= 50) {
    this.trustBadge = 'silver';
  } else if (this.reputation >= 20) {
    this.trustBadge = 'bronze';
  } else {
    this.trustBadge = 'none';
  }
};

const User = mongoose.model('User', userSchema);

export default User;
