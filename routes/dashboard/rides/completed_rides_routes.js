import { Router } from 'express'
import { CompletedRide } from '../../../models/completedrides.js'
import { User } from '../../../models/user.js'

const completedRidesRouter = Router()

completedRidesRouter.get('/rides', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const completedRides = await CompletedRide.find({ $and: [{ 'userId': userId }, { 'status': 'completed' }] }).sort({ createdAt: -1 })

        return res.status(200).send({ message: "Completed rides fetched successfully.", data: completedRides, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in fetching completed rides, Please try again." + err, statusCode: 500 })
    }
})

completedRidesRouter.delete('/delete', async (req, res) => {
    const { rideId } = req.query

    if (!rideId) {
        return res.status(404).send({ message: "Ride ID is required.", statusCode: 404 })
    }

    try {
        const ride = await CompletedRide.findOne({ '_id': rideId })

        if (!ride) {
            return res.status(404).send({ message: "Ride not found", statusCode: 404 })
        }

        await CompletedRide.deleteOne({ '_id': rideId })

        const updatedRides = await CompletedRide.find({ 'userId': ride.userId }).sort({ createdAt: -1 })

        return res.status(200).send({ message: "Ride deleted successfully.", data: updatedRides, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in deleting ride, Please try again." + err, statusCode: 500 })
    }
})

completedRidesRouter.delete('/rider/delete', async (req, res) => {
    const { rideId, userId } = req.query

    if (!rideId || !userId) {
        return res.status(404).send({ message: "Ride ID and User ID are required.", statusCode: 404 })
    }

    try {
        const user = await User.findOne({ '_id': userId })

        if (!user) {
            return res.status(404).send({ message: "User not found", statusCode: 404 })
        }

        const ride = user.completed_rides.find(ride => ride.toString() === rideId)

        if (!ride) {
            return res.status(404).send({ message: "Ride not found", statusCode: 404 })
        }

        await User.updateOne({ '_id': userId }, { $pull: { 'completed_rides': rideId } })

        const updatedUser = await User.findOne({ '_id': userId })

        return res.status(200).send({ message: "Ride deleted successfully.", data: updatedUser.completed_rides, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in deleting ride, Please try again." + err, statusCode: 500 })
    }
})

completedRidesRouter.get('/rides/rider', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = await User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const completedRides = user.completed_rides.map(async (ride) => {
            const rideData = await CompletedRide.findOne({ '_id': ride })

            if (!rideData) return null

            return rideData
        })

        const rides = await Promise.all(completedRides)
        const filteredRides = rides.filter(ride => ride !== null)

        return res.status(200).send({ message: "Completed rides fetched successfully.", data: filteredRides, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching completed rides, Please try again." + err, statusCode: 500 })
    }
})

completedRidesRouter.post('/rider/rate/driver', async (req, res) => {
    const { driverId, userId, rating, review, role } = req.body

    if (!driverId || !userId || !rating) {
        return res.status(404).send({ message: "Driver ID, User ID, Rating are required.", statusCode: 404 })
    }

    try {
        const user = await User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const driver = await User.findOne({ '_id': driverId })

        if (!driver) return res.status(404).send({ message: "Driver not found", statusCode: 404 })

        const reviewData = {
            userName: user.fullname,
            userPhoto: user.photo,
            userId: userId,
            rating: rating,
            review: review,
            received_as: role,
            createdAt: new Date()
        }

        const totalStars = driver.reviews.reduce((acc, review) => acc + review.rating, 0)
        const updatedRating = (totalStars + rating) / (driver.reviews.length + 1)

        await User.updateOne({ '_id': driverId }, { $push: { 'reviews': reviewData }, $set: { 'rating': updatedRating } })

        return res.status(200).send({ message: `${role==='driver'? 'Driver': 'Passenger'} rated successfully.`, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in rating driver, Please try again." + err, statusCode: 500 })
    }
})

export default completedRidesRouter