import express from 'express';
import bodyParser from 'body-parser';
import messageRoutes from './routes/messageRoutes.js';

const app = express();
app.use(bodyParser.json());

// Test auth shim: set req.user from x-user-id header (expects user id string)
app.use((req, res, next) => {
  const userId = req.header('x-user-id');
  if (userId) {
    req.user = { _id: userId, name: 'Test User' };
  }
  next();
});

app.use('/api/messages', messageRoutes);

export default app;
