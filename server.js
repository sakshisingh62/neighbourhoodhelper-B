import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import passport from 'passport';
import session from 'express-session';
import cookieParser from 'cookie-parser';
import connectDB from './config/db.js';
import { configurePassport } from './config/passport.js';
import { errorHandler, notFound } from './middleware/error.js';

// Import routes
import authRoutes from './routes/authRoutes.js';
import postRoutes from './routes/postRoutes.js';
import userRoutes from './routes/userRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import ratingRoutes from './routes/ratingRoutes.js';

// Load env vars
dotenv.config();

// Connect to database
connectDB();

// Initialize express
const app = express();
const httpServer = createServer(app);

// Socket.io setup
const io = new Server(httpServer, {
  cors: {
    origin: process.env.CLIENT_URL || process.env.VITE_API_URL || 'http://localhost:5173',
    credentials: true,
  },
});

// Middleware
app.use(cors({
  origin: process.env.CLIENT_URL || process.env.VITE_API_URL ||'http://localhost:5173',
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Session configuration for passport
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'your_session_secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === 'production',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  })
);

// Passport middleware
app.use(passport.initialize());
app.use(passport.session());
configurePassport();

// Serve static files from uploads directory
app.use('/uploads', express.static('uploads'));

// Routes
app.get('/', (req, res) => {
  res.json({
    message: 'Welcome to Neighborhood Helper API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      posts: '/api/posts',
      users: '/api/users',
      messages: '/api/messages',
      notifications: '/api/notifications',
      ratings: '/api/ratings',
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/users', userRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/ratings', ratingRoutes);
// Development-only debug routes (placed before error handlers so they are reachable)
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/debug/active-users', (req, res) => {
    try {
      const users = Array.from(activeUsers.keys());
      res.json({ activeUsers: users });
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  });
}

// Error handling
app.use(notFound);
app.use(errorHandler);

// Socket.io connection handling
const activeUsers = new Map();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // User joins with their ID
  socket.on('user:join', (userId) => {
    activeUsers.set(userId, socket.id);
    socket.userId = userId;
    console.log(`User ${userId} joined with socket ${socket.id}`);

    // Emit online users
    const onlineUserIds = Array.from(activeUsers.keys());
    console.log('📢 Broadcasting online users:', onlineUserIds);
    io.emit('users:online', onlineUserIds);
  });

  // User sends a message
  socket.on('message:send', (data) => {
    const { chatId, receiverId, message } = data;

    console.log('📨 message:send received:', {
      chatId,
      receiverId,
      senderId: socket.userId,
      messagePreview: message?.content?.substring(0, 30)
    });
    console.log('👥 Active users:', Array.from(activeUsers.keys()));
    console.log('🔍 Looking for receiver:', receiverId);

    // Send to specific receiver if online
    const receiverSocketId = activeUsers.get(receiverId);
    console.log('🎯 Receiver socket ID:', receiverSocketId || 'NOT FOUND');
    
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('message:receive', message);
      console.log('✅ Message sent to receiver socket:', receiverSocketId);
    } else {
      console.log('❌ Receiver not online or not found in activeUsers');
    }

    // Also emit to sender for confirmation
    socket.emit('message:sent', message);
    console.log('✅ Confirmation sent to sender');
  });

  // User is typing
  socket.on('typing:start', (data) => {
    const { receiverId, chatId } = data;
    const receiverSocketId = activeUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('typing:status', {
        userId: socket.userId,
        chatId,
        isTyping: true,
      });
    }
  });

  socket.on('typing:stop', (data) => {
    const { receiverId, chatId } = data;
    const receiverSocketId = activeUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('typing:status', {
        userId: socket.userId,
        chatId,
        isTyping: false,
      });
    }
  });

  // Message read receipt
  socket.on('message:read', (data) => {
    const { senderId, chatId } = data;
    const senderSocketId = activeUsers.get(senderId);
    if (senderSocketId) {
      io.to(senderSocketId).emit('message:read:confirm', { chatId });
    }
  });

  // Message delete
  socket.on('message:delete', (data) => {
    const { receiverId, messageId } = data;
    const receiverSocketId = activeUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('message:deleted', { messageId });
    }
  });

  // Chat cleared event
  socket.on('chat:cleared', (data) => {
    const { receiverId, chatId } = data;
    const receiverSocketId = activeUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('chat:cleared', { chatId });
    }
  });

  // Message reaction event
  socket.on('message:react', (data) => {
    const { receiverId, message } = data;
    const receiverSocketId = activeUsers.get(receiverId);
    if (receiverSocketId) {
      io.to(receiverSocketId).emit('message:react', { message });
    }
  });

  // Notification events
  socket.on('notification:new', (data) => {
    const { userId, notification } = data;
    const userSocketId = activeUsers.get(userId);
    if (userSocketId) {
      io.to(userSocketId).emit('notification:receive', notification);
    }
  });

  // Disconnect
  socket.on('disconnect', () => {
    if (socket.userId) {
      activeUsers.delete(socket.userId);
      console.log(`User ${socket.userId} disconnected`);
      
      // Emit updated online users
      const onlineUserIds = Array.from(activeUsers.keys());
      console.log('📢 Broadcasting updated online users:', onlineUserIds);
      io.emit('users:online', onlineUserIds);
    }
  });
});

// Make io accessible to routes
app.set('io', io);


// Start server
const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`Server running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err);
  // Close server & exit process
  httpServer.close(() => process.exit(1));
});
