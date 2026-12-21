import assert from "node:assert/strict";
import test from "node:test";
import bcrypt from "bcryptjs";
import User from "../models/User.js";
import { login, register } from "./auth.controller.js";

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

test("registration rejects invalid field types with a client error", async (t) => {
  replaceMethod(t, User, "exists", async () => {
    throw new Error("Database lookup should not run for invalid input");
  });

  const res = createResponse();
  await register({
    body: {
      name: "Test User",
      email: 42,
      password: "password123",
      phone: "9876543210",
      role: "patient"
    }
  }, res);

  assert.equal(res.statusCode, 400);
});

test("registration activates patients and leaves staff pending approval", async (t) => {
  const createdUsers = [];
  replaceMethod(t, User, "exists", async () => false);
  replaceMethod(t, User, "create", async (user) => {
    createdUsers.push(user);
    return { ...user, _id: "test-user-id" };
  });
  replaceMethod(t, bcrypt, "hash", async () => "test-password-hash");

  for (const role of ["patient", "doctor", "receptionist"]) {
    const res = createResponse();
    await register({
      body: {
        name: "Test User",
        email: `${role}@example.com`,
        password: "password123",
        phone: "9876543210",
        role
      }
    }, res);
    assert.equal(res.statusCode, 201);
  }

  assert.deepEqual(
    createdUsers.map(({ role, status }) => ({ role, status })),
    [
      { role: "patient", status: "active" },
      { role: "doctor", status: "pending" },
      { role: "receptionist", status: "pending" }
    ]
  );
});

test("pending staff cannot start OTP login or self-activate", async (t) => {
  let saved = false;
  replaceMethod(t, User, "findOne", async () => ({
    status: "pending",
    save: async () => {
      saved = true;
    }
  }));

  const res = createResponse();
  await login({ body: { phone: "9876543210", role: "doctor" } }, res);

  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /awaiting administrator approval/i);
  assert.equal(saved, false);
});
