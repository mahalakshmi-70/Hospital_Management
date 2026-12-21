import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import jwt from "jsonwebtoken";
import test from "node:test";
import appointmentRoutes from "./appointment.routes.js";
import doctorRoutes from "./doctor.routes.js";
import User from "../models/User.js";
import userRoutes from "./user.routes.js";

test("clinic routes enforce role permissions", async (t) => {
  const originalSecret = process.env.JWT_SECRET;
  const originalFindById = User.findById;
  process.env.JWT_SECRET = "test-only-signing-secret";
  const users = {
    "patient-test-id": { _id: "patient-test-id", role: "patient", status: "active" },
    "doctor-test-id": { _id: "doctor-test-id", role: "doctor", status: "active" }
  };
  User.findById = async (id) => users[id];

  const app = express();
  app.use(express.json());
  app.use("/api/users", userRoutes);
  app.use("/api/doctors", doctorRoutes);
  app.use("/api/appointments", appointmentRoutes);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();
    server.close();
    User.findById = originalFindById;
    if (originalSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalSecret;
  });

  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const patientToken = jwt.sign({ sub: "patient-test-id" }, process.env.JWT_SECRET);
  const doctorToken = jwt.sign({ sub: "doctor-test-id" }, process.env.JWT_SECRET);
  const patientDirectory = await fetch(`${baseUrl}/api/users/patients?q=an`, {
    headers: { Authorization: `Bearer ${patientToken}` }
  });
  const doctorBooking = await fetch(`${baseUrl}/api/appointments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${doctorToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({})
  });
  const anonymousDoctorSearch = await fetch(`${baseUrl}/api/doctors`);

  assert.equal(patientDirectory.status, 403);
  assert.equal(doctorBooking.status, 403);
  assert.equal(anonymousDoctorSearch.status, 401);
});
