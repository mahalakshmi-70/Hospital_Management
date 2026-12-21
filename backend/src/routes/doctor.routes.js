import { Router } from "express";
import { getDoctor, getDoctorAvailability, listDoctors } from "../controllers/clinic.controller.js";
import { asyncHandler } from "../middleware/asyncHandler.js";
import { allowRoles, authenticate } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, allowRoles("patient", "receptionist"));
router.get("/", asyncHandler(listDoctors));
router.get("/:doctorId/availability", asyncHandler(getDoctorAvailability));
router.get("/:doctorId", asyncHandler(getDoctor));

export default router;
