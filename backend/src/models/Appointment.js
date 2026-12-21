import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema({
  patient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  doctor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  status: {
    type: String,
    enum: ["requested", "confirmed", "rejected", "completed", "cancelled"],
    default: "requested"
  },
  reason: { type: String, trim: true, maxlength: 500, default: "" },
  activeSlotKey: { type: String }
}, { timestamps: true });

appointmentSchema.index({ activeSlotKey: 1 }, { unique: true, sparse: true });
appointmentSchema.index({ patient: 1, startAt: -1 });
appointmentSchema.index({ doctor: 1, startAt: -1 });

export default mongoose.model("Appointment", appointmentSchema);
