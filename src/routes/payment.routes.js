const express = require("express");
const crypto = require("crypto");
const { z } = require("zod");

const Course = require("../models/Course");
const Enrollment = require("../models/Enrollment");
const Payment = require("../models/Payment");
const { requireAuth, requireRole } = require("../middleware/auth");
const validate = require("../middleware/validate");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const { notifyUser } = require("../lib/realtime");

const router = express.Router();

// POST /api/payments/checkout — demo checkout: no gateway, always succeeds,
// records a Payment and enrolls the student.
// ponytail: no real gateway; swap the body for a Razorpay/Stripe order + webhook when payments go live.
router.post(
  "/checkout",
  requireAuth,
  requireRole("student"),
  validate(z.object({ courseId: z.string().min(1), method: z.enum(["card", "upi", "netbanking"]).default("card") })),
  asyncHandler(async (req, res) => {
    const course = await Course.findOne({ _id: req.body.courseId, status: "approved", deletedAt: null });
    if (!course) throw new AppError(404, "Course not found or not open for enrollment");

    const existing = await Enrollment.findOne({ studentId: req.user.id, courseId: course._id });
    if (existing?.status === "enrolled") throw new AppError(409, "Already enrolled");

    const payment = await Payment.create({
      studentId: req.user.id,
      courseId: course._id,
      amount: course.price || 0,
      method: req.body.method,
      reference: `BL-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
    });

    if (existing) {
      existing.status = "enrolled";
      existing.enrolledAt = new Date();
      await existing.save();
    } else {
      await Enrollment.create({ studentId: req.user.id, courseId: course._id });
    }

    await notifyUser(course.teacherId, {
      type: "new_enrollment",
      message: `${req.user.doc.name} enrolled in "${course.title}"`,
      relatedCourseId: course._id,
    });
    await notifyUser(req.user.id, {
      type: "payment_success",
      message: `Payment of $${payment.amount} received for "${course.title}"`,
      relatedCourseId: course._id,
    });

    res.status(201).json({ success: true, message: "Paid", data: { payment, course: { _id: course._id, title: course.title } } });
  })
);

// GET /api/payments/mine — student purchase history.
router.get(
  "/mine",
  requireAuth,
  requireRole("student"),
  asyncHandler(async (req, res) => {
    const data = await Payment.find({ studentId: req.user.id }).sort({ createdAt: -1 }).populate("courseId", "title category");
    res.json({ success: true, message: "OK", data });
  })
);

module.exports = router;
