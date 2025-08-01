import mongoose from 'mongoose'

const Payments = new mongoose.Schema({
    _id: String,
    user: { type: String, required: true },
    email: { type: String, required: true },
    type: { type: String, required: true },
    currency: { type: String, required: true },
    amount: { type: Number, required: true },
    status: { type: String, required: true },
    fee: { type: Number, required: true },
    received: { type: Number, required: true },
    created_at: { type: String, default: Date.now() }
})

export const Payment = mongoose.models.Payment || mongoose.model("Payment", Payments)
