import mongoose from 'mongoose'

const Notifications = new mongoose.Schema({
    _id: String,
    userId: { type: String, required: true },
    message: { type: String, required: true },
    is_read: { type: Boolean, default: false },
    type: { type: String, required: true },
    reference_url: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
})

export const Notification = mongoose.models.Notification || mongoose.model("Notification", Notifications)
