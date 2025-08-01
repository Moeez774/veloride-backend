import mongoose from "mongoose";

const Refunds = new mongoose.Schema({
    _id: String,
    requested_by: { type: String, required: true },
    requested_to: { type: String, required: true },
    requested_amount: { type: Number, required: true },
    refunded_amount: { type: Number, default: 0 },
    reason: { type: String, required: true },
    type: { type: String, required: true },
    message_from_request_by: { type: String, required: true },
    response_from_request_to: { type: String, required: true, default: "Not responded yet" },
    response_from_admin: { type: String, required: true, default: "Not responded yet" },
    status: { type: String, default: "pending" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
})

export const Refund = mongoose.models.Refund || mongoose.model("Refund", Refunds)