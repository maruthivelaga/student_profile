import { model } from '../persistence/model';
import { Schema, Types } from 'mongoose';

const studentSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    rollNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    branch: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      required: true,
      trim: true,
    },
    year: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    section: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    contactNumber: {
      type: String,
      trim: true,
      default: '',
    },
    counselorName: {
      type: String,
      default: '',
    },
    counselorEmpCode: {
      type: String,
      default: '',
      trim: true,
    },
    intermediatePercentage: {
      type: Number,
      default: 0,
    },
    hostelerStatus: {
      type: String,
      enum: ['H', 'D', ''],
      default: '',
    },
    gender: {
      type: String,
      enum: ['M', 'F', ''],
      default: '',
    },
    cgpa: {
      type: Number,
      default: 0,
    },
    attendancePct: {
      type: Number,
      default: 0,
    },
    overallScore: {
      type: Number,
      default: 0,
    },
    yearScores: {
      type: Schema.Types.Mixed,
      default: [],
    },
    initialConcession: {
      type: Number,
      default: 0,
    },
    concessionPercentage: {
      type: Number,
      default: 0,
    },
    scholarshipEligible: {
      type: Boolean,
      default: true,
    },
    scholarshipStatusHistory: {
      type: Schema.Types.Mixed,
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const Student = model('Student', studentSchema);
export default Student;
