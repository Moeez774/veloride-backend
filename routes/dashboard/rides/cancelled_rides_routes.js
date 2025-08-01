import { Router } from 'express'
import { CancelledRide } from '../../../models/cancelledrides.js'
import { User } from '../../../models/user.js'
import { Ride } from '../../../models/ride.js'
import { CompletedRide } from '../../../models/completedrides.js'

const cancelledRidesRouter = Router()

cancelledRidesRouter.get('/rides', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const cancelledRides = await CancelledRide.find({ $and: [{ 'userId': userId }, { 'status': 'cancelled' }] }).sort({ createdAt: -1 })

        return res.status(200).send({ message: "Cancelled rides fetched successfully.", data: cancelledRides, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in fetching cancelled rides, Please try again." + err, statusCode: 500 })
    }
})

cancelledRidesRouter.delete('/delete', async (req, res) => {
    const { rideId } = req.query

    if (!rideId) {
        return res.status(404).send({ message: "Ride ID is required.", statusCode: 404 })
    }

    try {
        const ride = await CancelledRide.findOne({ '_id': rideId })

        if (!ride) {
            return res.status(404).send({ message: "Ride not found", statusCode: 404 })
        }

        await CancelledRide.deleteOne({ '_id': rideId })

        const updatedRides = await CancelledRide.find({ 'userId': ride.userId }).sort({ createdAt: -1 })

        return res.status(200).send({ message: "Ride deleted successfully.", data: updatedRides, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in deleting ride, Please try again." + err, statusCode: 500 })
    }
})

//cancelled rides of rider
cancelledRidesRouter.get('/rides/rider', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = await User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        if (!user.cancelled_rides || user.cancelled_rides.length === 0) {
            return res.status(200).send({ message: "No cancelled rides found.", data: [], statusCode: 200 })
        }

        const cancelledRidesPromises = user.cancelled_rides.map(async (ride) => {
            let rideData = await Ride.findOne({ '_id': ride })

            if (!rideData) {
                rideData = await CancelledRide.findOne({ '_id': ride })
            }

            if (!rideData) {
                rideData = await CompletedRide.findOne({ '_id': ride })
            }

            return rideData
        })

        const rides = await Promise.all(cancelledRidesPromises)
        const filteredRides = rides.filter(ride => ride !== null)

        return res.status(200).send({ message: "Cancelled rides fetched successfully.", data: filteredRides, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching cancelled rides, Please try again." + err, statusCode: 500 })
    }
})

cancelledRidesRouter.delete('/rider/delete', async (req, res) => {
    const { rideId, userId } = req.query

    if (!rideId || !userId) {
        return res.status(404).send({ message: "Ride ID and User ID are required.", statusCode: 404 })
    }

    try {
        const user = await User.findOne({ '_id': userId })

        if (!user) {
            return res.status(404).send({ message: "User not found", statusCode: 404 })
        }

        const ride = user.cancelled_rides.find(ride => ride.toString() === rideId)

        if (!ride) {
            return res.status(404).send({ message: "Ride not found", statusCode: 404 })
        }

        await User.updateOne({ '_id': userId }, { $pull: { 'cancelled_rides': rideId } })

        const updatedUser = await User.findOne({ '_id': userId })

        return res.status(200).send({ message: "Ride deleted successfully.", data: updatedUser.cancelled_rides, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in deleting ride, Please try again." + err, statusCode: 500 })
    }
})

export default cancelledRidesRouter