import mongoose from 'mongoose';
import path from 'path';
import dotenv from 'dotenv';

require('../../database/environment').loadEnvironment();
const { register } = require('../../database/catalog');

// Keep Mongoose's casting, validation, password hooks and response hydration.
// In PostgreSQL mode its collection interface uses SQL, with no MongoDB client.
export const model: typeof mongoose.model = ((name: string, schema: any, ...args: any[]) => {
  const driver = process.env.DATABASE_DRIVER || 'postgres';
  if (!['postgres', 'mongodb-readonly'].includes(driver)) throw new Error('DATABASE_DRIVER must be postgres or mongodb-readonly');
  const postgres = driver === 'postgres';
  if (postgres) {
    schema.set('bufferCommands', false);
    schema.set('autoCreate', false);
    schema.set('autoIndex', false);
  }
  const result = (mongoose.model as any)(name, schema, ...args);
  const entry = register(result);
  if (postgres) {
    const { attach } = require('../../database/collection');
    attach(result.collection, entry);
  } else {
    schema.set('autoIndex', false);
    schema.set('autoCreate', false);
    for (const method of ['insertOne', 'insertMany', 'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndDelete', 'deleteOne', 'deleteMany', 'bulkWrite', 'replaceOne', 'findOneAndReplace', 'createIndex', 'createIndexes', 'drop', 'dropIndex', 'dropIndexes']) {
      (result.collection as any)[method] = () => { throw new Error('Legacy MongoDB mode is read-only'); };
    }
  }
  return result;
}) as typeof mongoose.model;
