import { model } from '../persistence/model';
import { Schema, Document, Types } from 'mongoose';

export interface ICounsellor extends Document {
  userId: Types.ObjectId;
  empCode: string;
  name: string;
  phone: string;
  assignedRollNumbers: string[];
  assignedStudentIds: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

const counsellorSchema = new Schema<ICounsellor>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    empCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    assignedRollNumbers: [
      {
        type: String,
        trim: true,
        uppercase: true,
      },
    ],
    assignedStudentIds: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Student',
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const Counsellor = model<ICounsellor>('Counsellor', counsellorSchema);
export default Counsellor;
