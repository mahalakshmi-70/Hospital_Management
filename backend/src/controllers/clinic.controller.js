import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import Appointment from "../models/Appointment.js";
import User from "../models/User.js";
import { normalizePhone } from "../utils/phone.js";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fail(status, message) {
  const error = new Error(message);
  error.status = status;
  throw error;
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseDate(value) {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function requireId(value, label) {
  if (typeof value !== "string" || !mongoose.isValidObjectId(value)) {
    fail(400, `A valid ${label} is required`);
  }
  return value;
}

function slotKey(doctorId, startAt) {
  return `${doctorId.toString()}:${startAt.toISOString()}`;
}

function publicDoctor(doctor) {
  return {
    id: doctor._id,
    name: doctor.name,
    specialization: doctor.specialization,
    consultationFee: doctor.consultationFee,
    bio: doctor.bio
  };
}

function validateAppointmentStatusTransition(role, current, next) {
  const transitions = {
    patient: {
      requested: ["cancelled"],
      confirmed: ["cancelled"]
    },
    doctor: {
      requested: ["confirmed", "rejected", "cancelled"],
      confirmed: ["completed", "cancelled"]
    },
    receptionist: {
      requested: ["confirmed", "cancelled"],
      confirmed: ["cancelled"]
    }
  };
  if (!transitions[role]?.[current]?.includes(next)) {
    fail(400, "That appointment status change is not allowed");
  }
}

export async function updateProfile(req, res) {
  if (!isObject(req.body)) return res.status(400).json({ message: "A profile object is required" });
  const allowedFields = req.user.role === "doctor"
    ? ["name", "email", "specialization", "consultationFee", "bio"]
    : ["name", "email"];
  const unexpectedField = Object.keys(req.body).find((key) => !allowedFields.includes(key));
  if (unexpectedField) return res.status(400).json({ message: `Profile field '${unexpectedField}' cannot be updated` });

  if (Object.prototype.hasOwnProperty.call(req.body, "name")) {
    if (typeof req.body.name !== "string" || !req.body.name.trim()) {
      return res.status(400).json({ message: "Name must be a non-empty string" });
    }
    req.user.name = req.body.name.trim();
  }
  if (Object.prototype.hasOwnProperty.call(req.body, "email")) {
    if (typeof req.body.email !== "string") {
      return res.status(400).json({ message: "Email must be a string" });
    }
    const email = req.body.email.trim().toLowerCase();
    if (!emailPattern.test(email)) return res.status(400).json({ message: "Enter a valid email address" });
    const existing = await User.exists({ email, _id: { $ne: req.user._id } });
    if (existing) return res.status(409).json({ message: "An account with this email already exists" });
    req.user.email = email;
  }
  if (req.user.role === "doctor") {
    if (Object.prototype.hasOwnProperty.call(req.body, "specialization")) {
      if (typeof req.body.specialization !== "string" || req.body.specialization.trim().length > 100) {
        return res.status(400).json({ message: "Specialization must be a string of at most 100 characters" });
      }
      req.user.specialization = req.body.specialization.trim();
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "consultationFee")) {
      if (typeof req.body.consultationFee !== "number" || !Number.isFinite(req.body.consultationFee) || req.body.consultationFee < 0) {
        return res.status(400).json({ message: "Consultation fee must be a non-negative number" });
      }
      req.user.consultationFee = req.body.consultationFee;
    }
    if (Object.prototype.hasOwnProperty.call(req.body, "bio")) {
      if (typeof req.body.bio !== "string" || req.body.bio.length > 1000) {
        return res.status(400).json({ message: "Bio must be a string of at most 1000 characters" });
      }
      req.user.bio = req.body.bio.trim();
    }
  }
  await req.user.save();
  return res.json({ user: req.user });
}

export async function updateAvailability(req, res) {
  if (!isObject(req.body) || !Array.isArray(req.body.slots) || req.body.slots.length > 100) {
    return res.status(400).json({ message: "Provide an availability slots array with at most 100 entries" });
  }
  const now = Date.now();
  const slots = [];
  for (const slot of req.body.slots) {
    const startAt = parseDate(slot?.startAt);
    const endAt = parseDate(slot?.endAt);
    if (!startAt || !endAt || startAt.getTime() <= now || endAt <= startAt) {
      return res.status(400).json({ message: "Every availability slot must have a future start and an end after its start" });
    }
    slots.push({ startAt, endAt });
  }
  slots.sort((left, right) => left.startAt - right.startAt);
  for (let index = 1; index < slots.length; index += 1) {
    if (slots[index].startAt < slots[index - 1].endAt) {
      return res.status(400).json({ message: "Availability slots cannot overlap" });
    }
  }
  req.user.availability = slots;
  await req.user.save();
  return res.json({ slots: req.user.availability });
}

export async function registerPatient(req, res) {
  if (!isObject(req.body)) return res.status(400).json({ message: "A patient profile object is required" });
  const { name, email, phone: rawPhone } = req.body;
  if (typeof name !== "string" || typeof email !== "string" || (typeof rawPhone !== "string" && typeof rawPhone !== "number")) {
    return res.status(400).json({ message: "Name, email and phone are required" });
  }
  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();
  const phone = normalizePhone(rawPhone);
  if (!normalizedName || !emailPattern.test(normalizedEmail)) {
    return res.status(400).json({ message: "Enter a valid name and email address" });
  }
  if (!phone) return res.status(400).json({ message: "Enter a valid phone number" });
  if (await User.exists({ $or: [{ email: normalizedEmail }, { phone }] })) {
    return res.status(409).json({ message: "An account with this email or phone already exists" });
  }
  const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
  try {
    const patient = await User.create({
      name: normalizedName,
      email: normalizedEmail,
      phone,
      passwordHash,
      role: "patient",
      status: "active"
    });
    return res.status(201).json({
      message: "Patient registered. They can sign in using phone OTP.",
      patient: { id: patient._id, name: patient.name, email: patient.email, phone: patient.phone }
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "An account with this email or phone already exists" });
    throw error;
  }
}

export async function listPatients(req, res) {
  const search = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (search.length < 2) return res.status(400).json({ message: "Search patients with at least two characters" });
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(escaped, "i");
  const patients = await User.find({
    role: "patient",
    status: "active",
    $or: [{ name: pattern }, { email: pattern }, { phone: pattern }]
  }).select("name email phone").sort({ name: 1 }).limit(50);
  return res.json({
    patients: patients.map(({ _id, name, email, phone }) => ({ id: _id, name, email, phone }))
  });
}

export async function listDoctors(req, res) {
  const query = { role: "doctor", status: "active" };
  const search = typeof req.query.q === "string" ? req.query.q.trim() : "";
  const specialization = typeof req.query.specialization === "string" ? req.query.specialization.trim() : "";
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    query.$or = [{ name: pattern }, { specialization: pattern }];
  }
  if (specialization) {
    const escaped = specialization.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    query.specialization = new RegExp(escaped, "i");
  }
  const doctors = await User.find(query)
    .select("name specialization consultationFee bio")
    .sort({ name: 1 })
    .limit(100);
  return res.json({ doctors: doctors.map(publicDoctor) });
}

export async function getDoctor(req, res) {
  requireId(req.params.doctorId, "doctor ID");
  const doctor = await User.findOne({
    _id: req.params.doctorId,
    role: "doctor",
    status: "active"
  }).select("name specialization consultationFee bio");
  if (!doctor) return res.status(404).json({ message: "Doctor not found" });
  return res.json({ doctor: publicDoctor(doctor) });
}

export async function getDoctorAvailability(req, res) {
  requireId(req.params.doctorId, "doctor ID");
  const from = parseDate(req.query.from);
  const to = parseDate(req.query.to);
  if (!from || !to || from >= to || to - from > 32 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ message: "Provide a valid availability date range of at most 32 days" });
  }
  const doctor = await User.findOne({
    _id: req.params.doctorId,
    role: "doctor",
    status: "active"
  }).select("availability");
  if (!doctor) return res.status(404).json({ message: "Doctor not found" });
  const slots = doctor.availability.filter(({ startAt }) => startAt >= from && startAt < to && startAt > new Date());
  const occupied = await Appointment.find({
    doctor: doctor._id,
    activeSlotKey: { $exists: true },
    startAt: { $gte: from, $lt: to }
  }).select("activeSlotKey");
  const occupiedKeys = new Set(occupied.map(({ activeSlotKey }) => activeSlotKey));
  return res.json({
    slots: slots.map((slot) => ({
      startAt: slot.startAt,
      endAt: slot.endAt,
      available: !occupiedKeys.has(slotKey(doctor._id, slot.startAt))
    }))
  });
}

export async function listAppointments(req, res) {
  const query = {};
  if (req.user.role === "patient") query.patient = req.user._id;
  if (req.user.role === "doctor") query.doctor = req.user._id;
  if (typeof req.query.status === "string" && req.query.status) {
    if (!["requested", "confirmed", "rejected", "completed", "cancelled"].includes(req.query.status)) {
      return res.status(400).json({ message: "Invalid appointment status filter" });
    }
    query.status = req.query.status;
  }
  const from = req.query.from ? parseDate(req.query.from) : null;
  const to = req.query.to ? parseDate(req.query.to) : null;
  if ((req.query.from && !from) || (req.query.to && !to) || (from && to && from >= to)) {
    return res.status(400).json({ message: "Provide a valid appointment date range" });
  }
  if (from || to) {
    query.startAt = {};
    if (from) query.startAt.$gte = from;
    if (to) query.startAt.$lt = to;
  }

  const search = typeof req.query.q === "string" ? req.query.q.trim() : "";
  if (search && req.user.role === "receptionist") {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(escaped, "i");
    const [patients, doctors] = await Promise.all([
      User.find({ role: "patient", $or: [{ name: pattern }, { email: pattern }, { phone: pattern }] }).select("_id").limit(100),
      User.find({ role: "doctor", $or: [{ name: pattern }, { specialization: pattern }] }).select("_id").limit(100)
    ]);
    const patientIds = patients.map(({ _id }) => _id);
    const doctorIds = doctors.map(({ _id }) => _id);
    if (!patientIds.length && !doctorIds.length) return res.json({ appointments: [] });
    query.$or = [];
    if (patientIds.length) query.$or.push({ patient: { $in: patientIds } });
    if (doctorIds.length) query.$or.push({ doctor: { $in: doctorIds } });
  }
  const appointments = await Appointment.find(query)
    .sort({ startAt: -1 })
    .limit(200)
    .populate("patient", "name email phone")
    .populate("doctor", "name specialization consultationFee")
    .populate("createdBy", "name role");
  return res.json({ appointments });
}

export async function createAppointment(req, res) {
  if (!isObject(req.body)) return res.status(400).json({ message: "An appointment object is required" });
  const doctorId = requireId(req.body.doctorId, "doctor ID");
  const startAt = parseDate(req.body.startAt);
  if (!startAt || startAt <= new Date()) return res.status(400).json({ message: "Choose an appointment time in the future" });
  const doctor = await User.findOne({ _id: doctorId, role: "doctor", status: "active" });
  if (!doctor) return res.status(404).json({ message: "Active doctor not found" });

  let patientId = req.user._id;
  if (req.user.role === "receptionist") patientId = requireId(req.body.patientId, "patient ID");
  const patient = await User.findOne({ _id: patientId, role: "patient", status: "active" });
  if (!patient) return res.status(404).json({ message: "Active patient not found" });
  const slot = doctor.availability.find(({ startAt: slotStart }) => slotStart.getTime() === startAt.getTime());
  if (!slot) return res.status(409).json({ message: "That time is not in the doctor's availability" });

  const reason = req.body.reason === undefined ? "" : req.body.reason;
  if (typeof reason !== "string" || reason.length > 500) {
    return res.status(400).json({ message: "Appointment reason must be a string of at most 500 characters" });
  }
  try {
    const appointment = await Appointment.create({
      patient: patient._id,
      doctor: doctor._id,
      createdBy: req.user._id,
      startAt: slot.startAt,
      endAt: slot.endAt,
      status: req.user.role === "receptionist" ? "confirmed" : "requested",
      reason: reason.trim(),
      activeSlotKey: slotKey(doctor._id, slot.startAt)
    });
    await appointment.populate([
      { path: "patient", select: "name email phone" },
      { path: "doctor", select: "name specialization consultationFee" },
      { path: "createdBy", select: "name role" }
    ]);
    return res.status(201).json({ appointment });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "That appointment slot has just been booked" });
    throw error;
  }
}

export async function updateAppointmentStatus(req, res) {
  if (!isObject(req.body) || typeof req.body.status !== "string") {
    return res.status(400).json({ message: "An appointment status is required" });
  }
  requireId(req.params.appointmentId, "appointment ID");
  const appointment = await Appointment.findById(req.params.appointmentId);
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  if (req.user.role === "patient" && !appointment.patient.equals(req.user._id)) {
    return res.status(404).json({ message: "Appointment not found" });
  }
  if (req.user.role === "doctor" && !appointment.doctor.equals(req.user._id)) {
    return res.status(404).json({ message: "Appointment not found" });
  }
  validateAppointmentStatusTransition(req.user.role, appointment.status, req.body.status);
  appointment.status = req.body.status;
  if (["cancelled", "rejected"].includes(req.body.status)) appointment.activeSlotKey = undefined;
  await appointment.save();
  await appointment.populate([
    { path: "patient", select: "name email phone" },
    { path: "doctor", select: "name specialization consultationFee" },
    { path: "createdBy", select: "name role" }
  ]);
  return res.json({ appointment });
}

export async function rescheduleAppointment(req, res) {
  if (req.user.role !== "receptionist") return res.status(403).json({ message: "Only receptionists can reschedule appointments" });
  if (!isObject(req.body)) return res.status(400).json({ message: "A new appointment time is required" });
  const startAt = parseDate(req.body.startAt);
  if (!startAt || startAt <= new Date()) return res.status(400).json({ message: "Choose an appointment time in the future" });
  requireId(req.params.appointmentId, "appointment ID");
  const appointment = await Appointment.findById(req.params.appointmentId);
  if (!appointment) return res.status(404).json({ message: "Appointment not found" });
  if (!["requested", "confirmed"].includes(appointment.status)) {
    return res.status(409).json({ message: "Only active appointments can be rescheduled" });
  }
  const doctor = await User.findById(appointment.doctor).select("availability");
  const slot = doctor?.availability.find(({ startAt: slotStart }) => slotStart.getTime() === startAt.getTime());
  if (!slot) return res.status(409).json({ message: "That time is not in the doctor's availability" });
  appointment.startAt = slot.startAt;
  appointment.endAt = slot.endAt;
  appointment.activeSlotKey = slotKey(appointment.doctor, slot.startAt);
  try {
    await appointment.save();
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "That appointment slot has just been booked" });
    throw error;
  }
  await appointment.populate([
    { path: "patient", select: "name email phone" },
    { path: "doctor", select: "name specialization consultationFee" },
    { path: "createdBy", select: "name role" }
  ]);
  return res.json({ appointment });
}
