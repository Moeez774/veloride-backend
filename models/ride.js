import mongoose, { mongo } from "mongoose";

const Rides = new mongoose.Schema({
    _id: String,
    userId: String,
    otp: String,
    driver_rating: Number,
    driverName: { type: String, required: true },
    status: { type: String, default: 'waiting' },
    rideDetails: {
        pickupLocation: {
            type: { type: String, required: true, default: 'Point' },
            pickupName: { type: String, required: true },
            coordinates: { type: [Number], required: true }
        },
        dropoffLocation: {
            type: { type: String, required: true, default: 'Point' },
            dropoffName: { type: String, required: true },
            coordinates: { type: [Number], required: true }
        },
        date: { type: Date, required: true },
        seats: { type: Number, required: true },
        bookedSeats: { type: Number, required: true },
        time: { type: String, required: true },
        vehicle: { type: String, required: true },
        distance: { type: String, required: true },
        duration: { type: String, required: true }
    },

    preferences: {
        rideType: String,
        ridePreferences: {
            luggageAllowed: { type: Boolean, default: true },
            petAllowed: { type: Boolean, default: false },
            smokingAllowed: { type: Boolean, default: false },
        },
        gender: { type: String, default: 'Any' }
    },
    budget: {
        totalBudget: { type: Number, required: true },
        current_fare: { type: Number, default: 0 },
        negotiate: { type: Boolean, default: false }
    },
    additionalInfo: {
        photo: { type: String, default: '' },
        note: { type: String, default: '' },
        verfication: {
            email: Boolean,
            number: Boolean
        },
        rating: { type: Number, default: 0 }
    },
    passengers: [
        {
            userId: String,
            phone: String,
            status: { type: String, default: 'pending' },
            fullname: String,
            message: { type: String, default: '' },
            verfication_status: { type: String, default: "pending" },
            photo: String,
            rating: Number,
            seatsBooked: Number,
            luggage: Boolean,
            pet: Boolean,
            smoking: Boolean,
            paying: Number,
        }
    ]
})
// Adding Geospatial Indexes
Rides.index({ "rideDetails.pickupLocation.coordinates": "2dsphere" })
Rides.index({ "rideDetails.dropoffLocation.coordinates": "2dsphere" })

export const Ride = mongoose.models.Ride || mongoose.model("Ride", Rides)