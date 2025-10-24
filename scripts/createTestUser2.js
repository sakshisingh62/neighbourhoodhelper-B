import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import dotenv from 'dotenv';

dotenv.config();

const createUser2 = async () => {
  try {
    await mongoose.connect('mongodb://localhost:27017/neighbourhood-helper');
    console.log('Connected to MongoDB');

    // Check if user2 exists
    let user2 = await User.findOne({ email: 'user2@test.com' });

    if (!user2) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('test123', salt);

      user2 = await User.create({
        name: 'Jane Smith',
        email: 'user2@test.com',
        password: hashedPassword,
        role: 'student',
        avatar: 'https://via.placeholder.com/150',
        location: {
          campus: 'Main Campus',
          building: 'Building B',
        },
        bio: 'Happy to help neighbors!',
        verified: true,
        reputation: 85,
        trustBadge: 'silver',
      });
      console.log('✅ User2 created:', user2.email, '- ID:', user2._id);
    } else {
      console.log('✅ User2 already exists:', user2.email, '- ID:', user2._id);
    }

    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
};

createUser2();
