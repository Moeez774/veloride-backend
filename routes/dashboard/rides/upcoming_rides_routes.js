import { Router } from 'express'
import { Ride } from '../../../models/ride.js'
import { User } from '../../../models/user.js'

const upcomingRidesRouter = Router()

upcomingRidesRouter.get('/rides', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const upcomingRides = await Ride.find({$and: [{ 'userId': userId }, { 'status': { $ne: 'cancelled' } }, { 'status': { $ne: 'completed' } }, { 'status': { $ne: 'expired' } }] }).sort({ createdAt: -1 })

        return res.status(200).send({ message: "Upcoming rides fetched successfully.", data: upcomingRides, statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error in fetching upcoming rides, Please try again." + err, statusCode: 500 })
    }
})

//upcoming rides of rider
upcomingRidesRouter.get('/rides/rider', async (req, res) => {
    const { userId } = req.query

    if (!userId) {
        return res.status(404).send({ message: "User ID is required.", statusCode: 404 })
    }

    try {

        const user = await User.findOne({ '_id': userId })

        if (!user) return res.status(404).send({ message: "User not found", statusCode: 404 })

        const upcomingRides = user.activeRides.map(async (ride) => {
            const rideData = await Ride.findOne({ '_id': ride })

            if (!rideData) return null

            return rideData
        })

        const rides = await Promise.all(upcomingRides)
        const filteredRides = rides.filter(ride => ride !== null)

        return res.status(200).send({ message: "Upcoming rides fetched successfully.", data: filteredRides, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching upcoming rides, Please try again." + err, statusCode: 500 })
    }
})

export default upcomingRidesRouter