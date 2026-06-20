import mongoose from 'mongoose';

export const connectDB = async (): Promise<void> => {
  try {
    const connString = process.env.MONGO_URI || 'mongodb://localhost:27017/edupulse';
    await mongoose.connect(connString);
    console.log(`📡 MongoDB Connected to: ${connString}`);
  } catch (error: any) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

export default connectDB;
