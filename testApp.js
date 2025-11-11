import express from 'express';
import bodyParser from 'body-parser';
import postRoutes from './routes/postRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';

const app = express();
app.use(bodyParser.json());

// Simple test auth shim: set req.user from x-user-id header (expects user id string)
app.use((req, res, next) => {
  const userId = req.header('x-user-id');
  if (userId) {
    req.user = { _id: userId, name: 'Test User' };
  }
  next();
});

app.use('/api/posts', postRoutes);
app.use('/api/ratings', ratingRoutes);

export default app;
