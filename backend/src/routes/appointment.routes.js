import { Router } from "express";
import {
  createAppointment,
  listAppointments,
  rescheduleAppointment,
  updateAppointmentStatus
} from "../controllers/clinic.controller.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { allowRoles, authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, allowRoles("patient", "doctor", "receptionist"));
router.get("/", asyncHandler(listAppointments));
router.post("/", allowRoles("patient", "receptionist"), asyncHandler(createAppointment));
router.patch("/:appointmentId/status", asyncHandler(updateAppointmentStatus));
router.patch("/:appointmentId/reschedule", allowRoles("receptionist"), asyncHandler(rescheduleAppointment));

export default router;
