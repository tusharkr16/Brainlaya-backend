const { Schema, model } = require("mongoose");

// Demo payments: there is no gateway, checkout always succeeds and records one of these.
const paymentSchema = new Schema(
  {
    studentId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    courseId: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ["card", "upi", "netbanking"], default: "card" },
    status: { type: String, enum: ["paid", "refunded"], default: "paid" },
    reference: { type: String, required: true },
  },
  { timestamps: true }
);

module.exports = model("Payment", paymentSchema);
