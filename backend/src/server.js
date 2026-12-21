import dotenv from "dotenv";
dotenv.config();
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import Appointment from "./models/Appointment.js";
import authRoutes from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import doctorRoutes from "./routes/doctor.routes.js";
import appointmentRoutes from "./routes/appointment.routes.js";

const app = express();
const configuredOrigins = (process.env.CLIENT_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);
app.use(cors({
  origin(origin, callback) {
    const isAllowed =
      !origin ||
      configuredOrigins.includes(origin) ||
      /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
    callback(isAllowed ? null : new Error("Origin not allowed by CORS"), isAllowed);
  }
}));
app.use(express.json());
app.get("/api/health", (_req, res) => res.json({ status: "ok", service: "hospital-api" }));
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/doctors", doctorRoutes);
app.use("/api/appointments", appointmentRoutes);
app.use((err, _req, res, _next) => {
  console.error(err);
  const status = err.status ||
    (err.code === 11000 ? 409 :
      err.name === "CastError" || err.name === "ValidationError" ? 400 : 500);
  res.status(status).json({
    message: status < 500 ? err.message : "Internal server error"
  });
});

const port = process.env.PORT || 5000;
try {
  await mongoose.connect(process.env.MONGO_URI);
  await Appointment.init();
  console.log("MongoDB connected");
  app.listen(port, () => console.log(`API running at http://localhost:${port}`));
} catch (error) {
  console.error("Could not connect to MongoDB:", error.message);
  process.exit(1);
}
