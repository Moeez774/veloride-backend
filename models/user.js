import mongoose from "mongoose";

const Users = new mongoose.Schema({
    _id: String,
    fullname: String,
    email: String,
    pass: String,
    number: String,
    city: String,
    photo: String,
    role: { type: String, default: 'Any' },
    isProvider: Boolean,
    contacts: [Object],
    rating: Number,
    gender: String,
    activeRides: [String],
    ownedRides: [String],
    car_details: {
        brand: { type: String, default: 'Any', required: false },
        model: { type: String, default: 'Any', required: false },
        color: { type: String, default: 'Any', required: false },
        avg_available_seats: { type: Number, default: 0, required: false },
    },
    completed_rides: [String],
    cancelled_rides: [String],
    createdAt: { type: Date, default: Date.now },
    reviews: [Object]
})

export const User = mongoose.models.User || mongoose.model("User", Users)