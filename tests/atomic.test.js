import mongoose from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import app from '../testApp.js';
import User from '../models/User.js';
import Post from '../models/Post.js';
import Rating from '../models/Rating.js';

let replSet;
let uri;

const canRunReplicaSet = Boolean(process.env.MONGO_TEST_URI);

beforeAll(async () => {
  if (process.env.MONGO_TEST_URI) {
    uri = process.env.MONGO_TEST_URI;
    await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
    return;
  }

  // Try to start an in-memory replica set; if it fails (native libs missing), tests will be skipped later
  try {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replSet.getUri();
    await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  } catch (err) {
    // Keep replSet undefined and allow tests to detect and skip
    console.warn('MongoMemoryReplSet failed to start:', err.message || err);
  }
});


afterAll(async () => {
  if (replSet) {
    try { await replSet.stop(); } catch (e) { /* ignore */ }
  }
  await mongoose.disconnect();
  try {
    if (typeof MongoMemoryServer.cleanup === 'function') {
      await MongoMemoryServer.cleanup();
    }
  } catch (e) {
    // ignore cleanup errors
  }
});

afterEach(async () => {
  if (mongoose.connection && mongoose.connection.db) {
    await mongoose.connection.db.dropDatabase();
  }
});

test('concurrent ratings update reputation and totals atomically', async () => {
  if (!process.env.MONGO_TEST_URI && !replSet) {
    // Environment cannot start an in-memory replica set (likely missing native libs).
    // Skip the test with an explanatory message.
    console.warn('\nSkipping atomic transaction test: no MONGO_TEST_URI provided and MongoMemoryReplSet failed to start (missing native libs).');
    return;
  }
  const rater1 = await User.create({ name: 'Rater1', email: 'rater1@test.com' });
  const rater2 = await User.create({ name: 'Rater2', email: 'rater2@test.com' });
  const ratedUser = await User.create({ name: 'RatedUser', email: 'rated@test.com' });

  // Create a completed post that references the ratedUser
  const post = await Post.create({ title: 'Help', description: 'desc', userId: ratedUser._id, status: 'completed' });

  // Fire two concurrent rating requests for the same ratedUser
  const body1 = { postId: post._id.toString(), ratedUserId: ratedUser._id.toString(), rating: 5 };
  const body2 = { postId: post._id.toString(), ratedUserId: ratedUser._id.toString(), rating: 4 };

  const req1 = request(app).post('/api/ratings').set('x-user-id', rater1._id.toString()).send(body1);
  const req2 = request(app).post('/api/ratings').set('x-user-id', rater2._id.toString()).send(body2);

  const results = await Promise.all([req1, req2]);

  // Both should have succeeded
  expect(results[0].status).toBe(201);
  expect(results[1].status).toBe(201);

  // Reload rated user
  const updated = await User.findById(ratedUser._id);

  // totalRatings should be 2
  expect(updated.totalRatings).toBe(2);

  // reputation should be 20 (10 + 10 for 5 and 4 -> both >=4 give +10)
  expect(updated.reputation).toBe(20);

  // averageRating should be (5 + 4)/2 = 4.5
  expect(updated.averageRating).toBeCloseTo(4.5);
});
