import mongoose from 'mongoose';
import path from 'path';
import { env } from './env';
import { isDesktopMode } from './runtime';
import { openDatabase, runMigrations } from '@atx/db';

/**
 * Initializes the data store.
 * In Web mode: connects to MongoDB Atlas.
 * In Desktop mode: initializes the local SQLite database and runs migrations.
 */
export async function connectDatabase(): Promise<void> {
  if (isDesktopMode) {
    // In desktop mode we are running inside the Electron main process.
    // Calling process.exit(1) here would destroy the BrowserWindow before IPC
    // can send an error message, causing "Object has been destroyed" crashes.
    // Instead, throw so startServer() rejects and Electron's startApiServer()
    // catches it and shows a native error dialog.
    const dbPath = process.env['ATX_DB_PATH'] ?? path.join(process.cwd(), 'atx-desktop.db');
    openDatabase(dbPath);
    runMigrations();
    console.log(`✅ Initialized SQLite database at ${dbPath}`);
    return;
  }

  try {
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI is not configured');
    }
    await mongoose.connect(env.MONGODB_URI);
    console.log('✅ Connected to MongoDB');

    mongoose.connection.on('error', (error) => {
      console.error('❌ MongoDB connection error:', error);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('⚠️ MongoDB disconnected');
    });
  } catch (error) {
    console.error('❌ Failed to connect to MongoDB:', error);
    process.exit(1);
  }
}
