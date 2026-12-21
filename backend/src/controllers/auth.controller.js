import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { getAccessTokenRequestId, sendWidgetOtp, verifyWidgetAccessToken, verifyWidgetOtp } from "../services/msg91.js";
import { normalizePhone } from "../utils/phone.js";

const publicUser = (user) => ({
  id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role, status: user.status
});

export async function register(req, res) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ message: "A registration object is required" });
    }
    const { name, email, password, phone: rawPhone, role } = req.body;
    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string" ||
      (typeof rawPhone !== "string" && typeof rawPhone !== "number") ||
      typeof role !== "string"
    ) {
      return res.status(400).json({ message: "Name, email, password, phone and role are required" });
    }
    if (!["patient", "doctor", "receptionist"].includes(role)) return res.status(400).json({ message: "Invalid role" });
    if (password.length < 8) return res.status(400).json({ message: "Password must be at least 8 characters" });
    const normalizedName = name.trim();
    const normalizedEmail = email.toLowerCase().trim();
    if (!normalizedName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ message: "Enter a valid name and email address" });
    }
    const phone = normalizePhone(rawPhone);
    if (!phone) return res.status(400).json({ message: "Enter a valid phone number with country code (digits only)" });
    if (await User.exists({ $or: [{ email: normalizedEmail }, { phone }] })) {
      return res.status(409).json({ message: "An account with this email or phone already exists" });
    }
    const passwordHash = await bcrypt.hash(password, 12);
    const status = role === "patient" ? "active" : "pending";
    const user = await User.create({ name: normalizedName, email: normalizedEmail, passwordHash, phone, role, status });
    return res.status(201).json({
      message: status === "active"
        ? "Account created. You can now log in."
        : "Account created and is awaiting administrator approval.",
      user: publicUser(user)
    });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ message: "An account with this email or phone already exists" });
    return res.status(500).json({ message: "Registration failed" });
  }
}

export async function login(req, res) {
  try {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
      return res.status(400).json({ message: "A login object is required" });
    }
    const { phone: rawPhone, role } = req.body;
    if (!rawPhone || !role) return res.status(400).json({ message: "Phone number and role are required" });
    if (!["patient", "doctor", "receptionist"].includes(role)) return res.status(400).json({ message: "Invalid role" });
    const phone = normalizePhone(rawPhone);
    if (!phone) return res.status(400).json({ message: "Enter a valid phone number with country code (digits only)" });
    const localIndianPhone = phone.startsWith("91") && phone.length === 12
      ? phone.slice(2)
      : null;
    const user = await User.findOne({ phone, role }) ||
      (localIndianPhone ? await User.findOne({ phone: localIndianPhone, role }) : null);
    if (!user) return res.status(401).json({ message: "No account found for this phone number and role" });
    if (user.status === "pending") return res.status(403).json({ message: "Your account is awaiting administrator approval." });
    if (user.status !== "active") return res.status(403).json({ message: "This account is not active. Contact support." });
    if (user.phone !== phone) {
      user.phone = phone;
      await user.save();
    }

    const requestId = await sendWidgetOtp(phone);
    const challenge = jwt.sign(
      {
        sub: user._id.toString(),
        phone,
        role,
        purpose: "phone-otp-login",
        msg91RequestId: requestId
      },
      process.env.JWT_SECRET,
      { expiresIn: "15m" }
    );
    return res.json({
      message: "An OTP has been sent to your registered phone number.",
      challenge,
      requestId
    });
  } catch (error) {
    console.error("Could not start phone login:", error.message);
    const providerMessage = error.message.includes("IPBlocked")
      ? "MSG91 blocked this server IP. This app now uses the Authkey for server-side OTP requests. Check that the backend server's public IP is allowed in the Authkey IP security settings."
      : error.message.startsWith("MSG91 ")
        ? error.message
        : "Could not start login verification. Check the server configuration and try again.";
    return res.status(502).json({
      message: providerMessage
    });
  }
}

export async function verifyOtp(req, res) {
  try {
    const { challenge, otp } = req.body;
    if (!challenge || typeof otp !== "string" || !/^\d{6}$/.test(otp.trim())) {
      return res.status(400).json({ message: "A login challenge and 6-digit OTP are required" });
    }
    let claims;
    try {
      claims = jwt.verify(challenge, process.env.JWT_SECRET);
    } catch {
      return res.status(400).json({ message: "Login challenge is invalid or expired. Please try again." });
    }
    if (
      claims.purpose !== "phone-otp-login" ||
      !claims.sub ||
      !claims.phone ||
      !claims.role ||
      !claims.msg91RequestId
    ) {
      return res.status(400).json({ message: "Login challenge is invalid or expired. Please try again." });
    }

    const accessToken = await verifyWidgetOtp(claims.msg91RequestId, otp.trim());
    await verifyWidgetAccessToken(accessToken);
    if (getAccessTokenRequestId(accessToken) !== claims.msg91RequestId) {
      return res.status(401).json({ message: "The verified OTP does not belong to this login request" });
    }

    const user = await User.findOne({ _id: claims.sub, phone: claims.phone, role: claims.role, status: "active" });
    if (!user) return res.status(401).json({ message: "Account is no longer active. Please start login again." });
    const token = jwt.sign({ sub: user._id.toString(), role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "1h" });
    return res.json({ message: "Login successful", token, user: publicUser(user) });
  } catch (error) {
    console.error("OTP verification failed:", error.message);
    const message = error.message.includes("IPBlocked")
      ? "MSG91 blocked this server IP. Check that the backend server's public IP is allowed in the Authkey IP security settings."
      : "Could not verify the OTP with MSG91. Please try again.";
    return res.status(502).json({ message });
  }
}
