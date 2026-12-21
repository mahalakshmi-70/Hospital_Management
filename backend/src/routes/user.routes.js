import { Router } from "express";
import { allowRoles, authenticate } from "../middleware/auth.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { listPatients, registerPatient, updateAvailability, updateProfile } from "../controllers/clinic.controller.js";
const router = Router();
router.get("/me", authenticate, (req, res) => {
  res.json({
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      role: req.user.role,
      status: req.user.status,
      specialization: req.user.specialization,
      consultationFee: req.user.consultationFee,
      bio: req.user.bio,
      availability: req.user.role === "doctor" ? req.user.availability : undefined
    }
  });
});
router.patch("/me", authenticate, asyncHandler(updateProfile));
router.patch("/me/availability", authenticate, allowRoles("doctor"), asyncHandler(updateAvailability));
router.get("/patients", authenticate, allowRoles("receptionist"), asyncHandler(listPatients));
router.post("/patients", authenticate, allowRoles("receptionist"), asyncHandler(registerPatient));
export default router;
