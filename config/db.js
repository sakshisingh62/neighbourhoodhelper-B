import mongoose from 'mongoose';

const connectDB = async () => {
  try {
    const uri = process.env.MONGODB_URI || process.env.MONGO_TEST_URI || 'mongodb://127.0.0.1:27017/neighbourhood-helper';
    if (!uri) {
      throw new Error('No MongoDB connection URI provided');
    }
    // Removed deprecated options: useNewUrlParser and useUnifiedTopology
    // These are no longer needed in MongoDB Driver v4.0.0+
    const conn = await mongoose.connect(uri);

    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error connecting to MongoDB: ${error.message}`);
    // Don't exit immediately here in dev — allow server to start for debugging socket issues.
    // In production we still want to fail fast, so exit if NODE_ENV=production.
    if (process.env.NODE_ENV === 'production') process.exit(1);
  }
};

export default connectDB;
