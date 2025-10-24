import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import dotenv from 'dotenv';

dotenv.config();

const sampleUsers = [
  {
    name: 'Alex Johnson',
    email: 'alex@test.com',
    password: 'test123',
    role: 'student',
    campus: 'Main Campus',
    building: 'Building C',
    bio: 'Computer Science student, love helping with tech issues!',
    trustBadge: 'bronze',
  },
  {
    name: 'Maria Garcia',
    email: 'maria@test.com',
    password: 'test123',
    role: 'resident',
    campus: 'East Campus',
    building: 'Building D',
    bio: 'Happy to help with gardening and cooking tips 🌱',
    trustBadge: 'gold',
  },
  {
    name: 'David Chen',
    email: 'david@test.com',
    password: 'test123',
    role: 'staff',
    campus: 'Main Campus',
    building: 'Admin Block',
    bio: 'Facilities manager, here to help with repairs and maintenance',
    trustBadge: 'silver',
  },
  {
    name: 'Sarah Williams',
    email: 'sarah@test.com',
    password: 'test123',
    role: 'student',
    campus: 'West Campus',
    building: 'Building E',
    bio: 'Art student offering tutoring and creative help!',
    trustBadge: 'bronze',
  },
];

const createMultipleUsers = async () => {
  try {
    await mongoose.connect('mongodb://localhost:27017/neighbourhood-helper');
    console.log('✅ Connected to MongoDB\n');

    for (const userData of sampleUsers) {
      // Check if user already exists
      const existingUser = await User.findOne({ email: userData.email });
      
      if (existingUser) {
        console.log(`⏭️  Skipped ${userData.name} (${userData.email}) - already exists`);
        continue;
      }

      // Hash password
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(userData.password, salt);

      // Create user
      const newUser = await User.create({
        name: userData.name,
        email: userData.email,
        password: hashedPassword,
        role: userData.role,
        location: {
          campus: userData.campus,
          building: userData.building,
        },
        bio: userData.bio,
        verified: true,
        reputation: Math.floor(Math.random() * 50) + 50, // Random 50-100
        trustBadge: userData.trustBadge,
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(userData.name)}&background=random&size=150`,
      });

      console.log(`✅ Created: ${newUser.name} (${newUser.email}) - ID: ${newUser._id}`);
    }

    console.log('\n🎉 All users created successfully!');
    console.log('\nYou can login with any of these:');
    console.log('- Email: alex@test.com | Password: test123');
    console.log('- Email: maria@test.com | Password: test123');
    console.log('- Email: david@test.com | Password: test123');
    console.log('- Email: sarah@test.com | Password: test123');
    console.log('- Email: user2@test.com | Password: test123');
    console.log('- Email: test@test.com | Password: test123');

    await mongoose.connection.close();
    process.exit(0);
  } catch (err) {
    console.error('❌ Error:', err);
    process.exit(1);
  }
};

createMultipleUsers();
