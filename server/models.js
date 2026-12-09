import mongoose from "mongoose";
import { levels, hours } from "./policy.js";
const { Schema } = mongoose;
const userRef = { type: Schema.Types.ObjectId, ref: "User" };
export const User = mongoose.model(
  "User",
  new Schema(
    {
      name: { type: String, required: true, maxlength: 80 },
      email: { type: String, lowercase: true, unique: true, required: true },
      passwordHash: { type: String, required: true, select: false },
      role: {
        type: String,
        enum: ["EMPLOYEE", "AGENT", "ADMIN"],
        default: "EMPLOYEE",
      },
      active: { type: Boolean, default: true },
    },
    { timestamps: true },
  ),
);
export const categories = [
  "Network",
  "Hardware",
  "Software",
  "Access",
  "Other",
];
const ticketSchema = new Schema(
  {
    title: { type: String, required: true, maxlength: 140 },
    description: { type: String, required: true, maxlength: 4000 },
    category: { type: String, enum: categories, required: true },
    impact: { type: String, enum: levels, required: true },
    urgency: { type: String, enum: levels, required: true },
    priority: { type: String, enum: Object.keys(hours), required: true },
    createdBy: { ...userRef, required: true },
    assignedTo: { ...userRef, default: null },
    status: {
      type: String,
      enum: ["OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"],
      default: "OPEN",
    },
    dueAt: { type: Date, required: true },
    resolvedAt: Date,
    comments: [{ author: String, message: String, at: Date }],
    history: [{ actor: String, status: String, at: Date }],
  },
  { timestamps: true, optimisticConcurrency: true },
);
ticketSchema.index({ assignedTo: 1, status: 1 });
ticketSchema.index({ createdBy: 1, createdAt: -1 });
export const Ticket = mongoose.model("Ticket", ticketSchema);
