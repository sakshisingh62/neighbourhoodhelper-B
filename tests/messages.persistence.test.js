import mongoose from 'mongoose';
import { MongoMemoryReplSet, MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';

import app from '../messageTestApp.js';
import User from '../models/User.js';
import Message from '../models/Message.js';

let replSet;
let uri;

beforeAll(async () => {
  if (process.env.MONGO_TEST_URI) {
    uri = process.env.MONGO_TEST_URI;
    await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
    return;
  }

  try {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    uri = replSet.getUri();
    await mongoose.connect(uri, { useNewUrlParser: true, useUnifiedTopology: true });
  } catch (err) {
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

test('message POST persists and GET returns it', async () => {
  if (!process.env.MONGO_TEST_URI && !replSet) {
    console.warn('\nSkipping message persistence test: no MONGO_TEST_URI provided and MongoMemoryReplSet failed to start (missing native libs).');
    return;
  }

  // Create two users
  const sender = await User.create({ name: 'Sender', email: 'sender@test.com' });
  const receiver = await User.create({ name: 'Receiver', email: 'receiver@test.com' });

  const ids = [sender._id.toString(), receiver._id.toString()].sort();
  const chatId = `${ids[0]}_${ids[1]}`;

  // Post a message as sender
  const body = { receiverId: receiver._id.toString(), content: 'Hello from test' };
  const postRes = await request(app).post('/api/messages').set('x-user-id', sender._id.toString()).send(body);
  expect(postRes.status).toBe(201);
  expect(postRes.body).toHaveProperty('_id');
  expect(postRes.body.chatId).toBe(chatId);

  // GET messages for chatId
  const getRes = await request(app).get(`/api/messages/${chatId}`).set('x-user-id', sender._id.toString());
  expect(getRes.status).toBe(200);
  expect(getRes.body.messages).toHaveLength(1);
  expect(getRes.body.messages[0]._id).toBe(postRes.body._id);
  expect(getRes.body.messages[0].content).toBe('Hello from test');
});
