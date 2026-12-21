import assert from "node:assert/strict";
import test from "node:test";
import Appointment from "../models/Appointment.js";
import User from "../models/User.js";
import {
  createAppointment,
  updateAppointmentStatus,
  updateAvailability,
  updateProfile
} from "./clinic.controller.js";

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    }
  };
}

function replaceMethod(t, target, method, replacement) {
  const original = target[method];
  target[method] = replacement;
  t.after(() => {
    target[method] = original;
  });
}

test("profile updates reject protected phone changes", async () => {
  let saved = false;
  const res = createResponse();
  await updateProfile({
    user: {
      role: "patient",
      phone: "919876543210",
      save: async () => {
        saved = true;
      }
    },
    body: { phone: "919999999999" }
  }, res);

  assert.equal(res.statusCode, 400);
  assert.equal(saved, false);
});

test("availability rejects overlapping slots", async () => {
  let saved = false;
  const res = createResponse();
  const startAt = new Date(Date.now() + 60 * 60 * 1000);
  const secondStart = new Date(startAt.getTime() + 15 * 60 * 1000);
  await updateAvailability({
    user: {
      availability: [],
      save: async () => {
        saved = true;
      }
    },
    body: {
      slots: [
        { startAt: startAt.toISOString(), endAt: new Date(startAt.getTime() + 30 * 60 * 1000).toISOString() },
        { startAt: secondStart.toISOString(), endAt: new Date(secondStart.getTime() + 30 * 60 * 1000).toISOString() }
      ]
    }
  }, res);

  assert.equal(res.statusCode, 400);
  assert.match(res.body.message, /cannot overlap/i);
  assert.equal(saved, false);
});

test("a concurrent booking conflict returns HTTP 409", async (t) => {
  const doctorId = "64b000000000000000000001";
  const patientId = "64b000000000000000000002";
  const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);
  const doctor = {
    _id: doctorId,
    availability: [{ startAt, endAt }]
  };
  const patient = { _id: patientId };
  replaceMethod(t, User, "findOne", async (query) => query.role === "doctor" ? doctor : patient);
  replaceMethod(t, Appointment, "create", async (document) => {
    assert.equal(document.activeSlotKey, `${doctorId}:${startAt.toISOString()}`);
    throw Object.assign(new Error("Duplicate active slot"), { code: 11000 });
  });

  const res = createResponse();
  await createAppointment({
    user: { role: "patient", _id: patientId },
    body: { doctorId, startAt: startAt.toISOString() }
  }, res);

  assert.equal(res.statusCode, 409);
  assert.match(res.body.message, /slot has just been booked/i);
});

test("cancelling an owned appointment releases its active slot", async (t) => {
  const patientId = "64b000000000000000000002";
  let saved = false;
  const appointment = {
    patient: { equals: (id) => id === patientId },
    doctor: { equals: () => false },
    status: "requested",
    activeSlotKey: "doctor:slot",
    save: async () => {
      saved = true;
    },
    populate: async () => appointment
  };
  replaceMethod(t, Appointment, "findById", async () => appointment);

  const res = createResponse();
  await updateAppointmentStatus({
    user: { role: "patient", _id: patientId },
    params: { appointmentId: "64b000000000000000000003" },
    body: { status: "cancelled" }
  }, res);

  assert.equal(saved, true);
  assert.equal(appointment.status, "cancelled");
  assert.equal(appointment.activeSlotKey, undefined);
});
