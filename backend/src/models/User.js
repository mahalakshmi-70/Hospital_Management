import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 100 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true, select: false },
  phone: { type: String, required: true, unique: true, sparse: true, trim: true },
  role: { type: String, enum: ["patient", "doctor", "receptionist"], required: true },
  status: { type: String, enum: ["active", "pending", "rejected"], default: "active" },
  specialization: { type: String, trim: true, maxlength: 100, default: "" },
  consultationFee: { type: Number, min: 0, default: 0 },
  bio: { type: String, trim: true, maxlength: 1000, default: "" },
  availability: {
    type: [{
      _id: false,
      startAt: { type: Date, required: true },
      endAt: { type: Date, required: true }
    }],
    default: []
  }
}, { timestamps: true });

export default mongoose.model("User", userSchema);
