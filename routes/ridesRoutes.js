import { Router } from 'express'
import { Ride } from '../models/ride.js'
import { jwtVerify } from 'jose'
import { User } from '../models/user.js'
import { CancelledRide } from '../models/cancelledrides.js'
import { SavedRoute } from '../models/savedroutes.js'
import { CompletedRide } from '../models/completedrides.js'
import { v4 as uuidv4 } from 'uuid'
import { Wallet } from '../models/wallet.js'
import { Notification } from '../models/notification.js'

const rideRouter = Router()

rideRouter.post('/offer-ride', async (req, res) => {
    const { data } = req.body

    // returning error if all fields are not filled properly
    if (data.pickupName === '' || data.dropoffLocation === '' || data.date === '' || data.time === '' || data.vehicle === '') {
        return res.status(404).send({ message: "Please fill out all required fields for proceeding.", statusCode: 404 })
    }

    const currentDate = new Date()

    // Get today's date in YYYY-MM-DD format
    const today = new Date()
    const todayStr = today.toISOString().split('T')[0]

    // Get selected date in YYYY-MM-DD format and add one day
    const selectedDate = new Date(data.date)
    selectedDate.setDate(selectedDate.getDate() + 1)
    const selectedDateStr = selectedDate.toISOString().split('T')[0]

    if (selectedDateStr < todayStr) {
        return res.status(404).send({ message: "Please choose today or an upcoming date.", statusCode: 404 })
    }

    // If date is today, check if time has passed
    if (selectedDateStr === todayStr) {
        const now = new Date()
        const [time, period] = data.time.split(' ')
        let [hours, minutes] = time.split(':').map(Number)

        // Convert to 24-hour format
        if (period === 'PM' && hours !== 12) hours += 12
        if (period === 'AM' && hours === 12) hours = 0

        const selectedTime = new Date()
        selectedTime.setHours(hours, minutes, 0, 0)

        if (selectedTime < now) {
            return res.status(404).send({ message: "The selected time has already passed for today. Please choose a future time.", statusCode: 404 })
        }
    }

    for (let i = 0; i < data.totalBudget.length; i++) {
        const n = parseInt(data.totalBudget.charAt(i))
        if (Number.isNaN(n)) return res.status(404).send({ message: "Only number type is allowed in total budget field.", statusCode: 404 })
    }

    const otp = uuidv4().slice(0, 4)

    const rideInfo = {
        _id: data._id,
        userId: data.userId,
        driver_rating: data.driver_rating,
        driverName: data.driverName,
        otp: otp,

        // ride details
        rideDetails: {
            pickupLocation: {
                type: 'Point',
                pickupName: data.pickupName,
                coordinates: data.coordinates,
            },
            dropoffLocation: {
                type: 'Point',
                dropoffName: data.dropoffLocation,
                coordinates: data.dropLocationCoordinates,
            },
            date: data.date,
            seats: data.seats,
            bookedSeats: 0,
            time: data.time,
            vehicle: data.vehicle,
            distance: data.distance,
            duration: data.duration
        },

        //preferencess
        preferences: {
            rideType: data.rideType,
            ridePreferences: {
                luggageAllowed: data.luggageAllowed,
                petAllowed: data.petAllowed,
                smokingAllowed: data.smokingAllowed,
            },
            gender: data.gender,
        },

        //budget details
        budget: {
            totalBudget: data.totalBudget,
            current_fare: data.totalBudget / 1.5,
            negotiate: data.negotiate,
        },

        //additonal info
        additionalInfo: {
            photo: data.photo,
            note: data.note,
            verfication: {
                email: data.email,
                number: data.number,
            },
            rating: data.rating,
        },
        passengers: data.passengers || [],
    }

    try {
        await Ride.create(rideInfo)
        await User.updateOne({ _id: data.userId }, { $push: { ownedRides: data._id } })

        //notification for ride created
        const notification = {
            _id: uuidv4(),
            userId: data.userId,
            message: `Your ride with ID #${data._id.slice(-5)} has been created. Please be ready at your pickup point.`,
            type: 'rideCreated',
            is_read: false,
            reference_url: `/dashboard/manage-rides`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        //nottification for ride otp
        const otpNotification = {
            _id: otp,
            userId: data.userId,
            message: `Use the OTP **${otp}** to verify your ride. Do not share this code with anyone.`,
            type: 'otpArrived',
            is_read: false,
            reference_url: `/dashboard/manage-rides`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        await Notification.create(notification)
        await Notification.create(otpNotification)

        return res.status(200).send({ message: "Ride created successfully. Your ride is now public to all. Go safe and contact us if any issue occurs.", otp: otp, otpNotification: otpNotification, notification: notification, ride: rideInfo, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error creating ride, Please try again" + err, statusCode: 500 })
    }
})

// for fecthing rides near user's location
rideRouter.post("/fetchRides", async (req, res) => {
    const { userLocation, userId } = req.body

    if (!userLocation) return res.status(404).send({ message: "Invalid user's location.", statusCode: 404 })

    // fetching rides near user's location
    try {
        const rides = await Ride.find({
            $and: [{ 'userId': { $ne: userId } },
            {
                'rideDetails.pickupLocation.coordinates': {
                    $near: {
                        $geometry: {
                            type: "Point",
                            coordinates: userLocation,
                        },
                        $maxDistance: 50000,
                    }
                }
            }]
        })

        return res.status(200).send({ message: "Rides fetched.", statusCode: 200, data: rides })
    } catch (err) {
        return res.status(500).send({ message: "Error fetching rides." + err, statusCode: 500, data: "Error" })
    }
})

// for cheking user own any ride or not
rideRouter.get('/check-user-ride', async (req, res) => {
    const cookie = req.cookies?.token;

    // Return if cookie is not present meaning the user is not logged in
    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 });
    }

    try {
        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        const user = await Ride.findOne({ 'userId': payload._id })

        if (!user) {
            return res.status(404).send({ message: "User not found.", data: 'No', statusCode: 404 })
        }

        return res.status(200).send({ message: "Fetched", data: user, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in fetching user's data", statusCode: 500 })
    }
})

// for fetching data of specific ride
rideRouter.get("/fetchRide", async (req, res) => {
    const rideId = req.query.rideId
    const by = req.query.by

    if (!rideId) return res.status(404).send({ message: "Ride Id not found.", statusCode: 404 })

    try {

        const ride = await Ride.findOne({ '_id': rideId })
        const completedRide = await CompletedRide.findOne({ '_id': rideId })

        //fetching wallet also
        if (by) {
            const wallet = await Wallet.findOne({ '_id': by })
            return res.status(200).send({ message: "Ride data fetched.", data: ride ? ride : completedRide, completedRide: completedRide, wallet: wallet, statusCode: 200 })
        }

        return res.status(200).send({ message: "Ride data fetched.", data: ride ? ride : completedRide, completedRide: completedRide, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching ride's data, Please try again.", statusCode: 500 })
    }

})

//for fetching user's owned rides
rideRouter.post('/owned-rides', async (req, res) => {
    const { userId } = req.body

    if (!userId) return res.status(404).send({ message: "Invalid user id.", statusCode: 404 })
    try {
        const rides = await Ride.find({ 'userId': userId })
        return res.status(200).send({ message: "Rides Fethced.", data: rides, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in fetching user's rides: " + err, statusCode: 500 })
    }
})

//for caluclating average price of two routes
rideRouter.post('/fetchPrice', async (req, res) => {
    const { pickupLocation, dropOffLocation, vehicle } = req.body

    const vehicles = { compact_car: 13, sedan: 11, suv: 10, luxury_car: 10 }
    const multipliers = {
        compact_car: 2,
        sedan: 2.3,
        suv: 2.6,
        luxury_car: 3
    }

    if (vehicle === '') return res.status(404).send({ message: "Vehicle type not selected. Please choose one to proceed.", statusCode: 404 })

    const accessToken = process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN

    try {
        // fetching distance from pickup route to dropoff
        const url = `https://api.mapbox.com/directions/v5/mapbox/driving/${pickupLocation.long},${pickupLocation.lat};${dropOffLocation.long},${dropOffLocation.lat}?access_token=${accessToken}`

        const info = await fetch(url)
        const jsonInfo = await info.json()

        if (jsonInfo.code === 'Ok') {
            const route = jsonInfo.routes[0];
            const distance = (route.distance / 1000).toFixed(2)
            const fuelPrice = 256.63
            const realVehicle = vehicle.split(" ").join("_").toLowerCase()

            //calculating fuel prices
            const totalFuelInLitre = distance / vehicles[realVehicle==='suvs' ? 'suv' : realVehicle === 'luxury_cars' ? 'luxury_car' : realVehicle]
            const fuelCost = totalFuelInLitre * fuelPrice
            const initialPrice = Math.round(fuelCost * 1.10)
            const price = Math.round(initialPrice * multipliers[realVehicle==='suvs' ? 'suv' : realVehicle === 'luxury_cars' ? 'luxury_car' : realVehicle])

            //fare by bookedSeats
            const withZero = Math.round(price / (0 + 1.5))
            const withOne = Math.round(price / (1 + 1.5))
            const withTwo = Math.round(price / (2 + 1.5))
            const withThree = Math.round(price / (3 + 1.5))
            const withFour = Math.round(price / (4 + 1.5))

            const allFares = [
                {
                    bookedSeats: 0,
                    fare: withZero
                },
                {
                    bookedSeats: 1,
                    fare: withOne
                },
                {
                    bookedSeats: 2,
                    fare: withTwo
                },
                {
                    bookedSeats: 3,
                    fare: withThree
                },
                {
                    bookedSeats: 4,
                    fare: withFour
                }
            ]

            return res.status(200).send({ message: "Price fetched", price: price, allFares: allFares, statusCode: 200 })
        }
        else {
            return res.status(500).send({ message: "No average fare found for these routes. Please choose valid locations.", statusCode: 500 })
        }
    } catch (err) {
        return res.status(500).send({ message: "Error fetching price for these routes, Please select your locations again." + err, statusCode: 500 })
    }
})

//function for macthing best ride
function findRide(rides, data) {
    const bestRides = rides.filter(ride => {
        const rideDate = new Date(ride.rideDetails.date).toISOString().split("T")[0]
        const preferredDate = String(data.date).split("T")[0]
        const rideTime = `${rideDate} ${ride.rideDetails.time}`
        const preferredTime = `${preferredDate} ${data.time}`

        //comverting in milliseconds for checking near user's time rides
        const rideDateInMs = new Date(rideTime).getTime()
        const preferredDateInMs = new Date(preferredTime).getTime()

        //appliying conditions for best match
        const withInTimeRange = (rideDateInMs >= preferredDateInMs) && (rideDateInMs - preferredDateInMs <= 86400000)
        const validBudget = Math.round(data.price * 1.10)
        const activeFare = ride.budget.totalBudget / (ride.rideDetails.bookedSeats + 1.5)
        const withinBudget = activeFare <= validBudget
        const withinSeats = (ride.rideDetails.seats - ride.rideDetails.bookedSeats) >= data.passengers
        const isNotDriver = ride.userId !== data.userId

        return (withInTimeRange && withinBudget && withinSeats && isNotDriver && ride.status === 'waiting') || ride.passengers.some(passenger => passenger.userId === data.userId)
    })

    return bestRides
}

//for fetching cheapest rides
function fetchCheapest(rides) {
    // for taking cheapest rides
    let sortedRides = rides.filter(ride => ride)
    sortedRides.sort((a, b) => a.budget.totalBudget - b.budget.totalBudget)

    const cheapestRides = sortedRides.length / 2

    const allCheapestRides = sortedRides.filter((ride, index) => {
        return sortedRides.length === 1 || index + 1 <= cheapestRides;
    })
    return allCheapestRides
}

//for fetching preference based rides
function fetchPreferred(rides, data) {
    const preferredRides = rides.filter((ride) => {
        const luggageAllowed = ride.preferences.ridePreferences.luggageAllowed === data.luggage
        const petAllowed = ride.preferences.ridePreferences.petAllowed === data.petFriendly
        const smokingAllowed = ride.preferences.ridePreferences.smokingAllowed === data.smoking
        const rideType = ride.preferences.rideType === data.rideType

        if (data.gender === "Female") {
            const isFemale = data.gender === ride.preferences.gender

            return luggageAllowed && petAllowed && smokingAllowed && rideType && isFemale
        }

        return luggageAllowed && petAllowed && smokingAllowed && rideType
    })

    return preferredRides
}

//for saving searched rides
async function saveSearched(data, rides) {
    const searched = rides.map(async (ride) => {
        const token = uuidv4() // generating unqiue token for ride

        const searchedRoute = {
            _id: `${data.userId}-${ride._id}`,
            userId: data.userId,
            token: token,
            rideId: ride._id,
            from: {
                type: "Point",
                name: ride.rideDetails.pickupLocation.pickupName,
                coordinates: ride.rideDetails.pickupLocation.coordinates
            },
            to: {
                type: "Point",
                name: ride.rideDetails.dropoffLocation.dropoffName,
                coordinates: ride.rideDetails.dropoffLocation.coordinates
            },
            date: ride.rideDetails.date,
            time: ride.rideDetails.time,
            vehicle: ride.rideDetails.vehicle,
            currentFare: ride.budget.totalBudget / (ride.rideDetails.bookedSeats + 1.5),
            seats: ride.rideDetails.seats,
            bookedSeats: ride.rideDetails.bookedSeats,
            isCompleted: false,
            isFavorite: false
        }

        await SavedRoute.updateOne({ '_id': `${data.userId}-${ride._id}` }, {
            $set: searchedRoute
        }, { upsert: true })
    })

    await Promise.all(searched)
}

//finding best ride according to user's search
rideRouter.post('/find-ride', async (req, res) => {
    const { data } = req.body

    try {

        const pickupCoordinates = [data.location.long, data.location.lat]
        const dropoffCoordinates = [data.dropLocation.long, data.dropLocation.lat]

        // first checking any ride mathcing these coordinates
        const rides = await Ride.find({ $and: [{ 'userId': { $ne: data.userId } }, { 'rideDetails.pickupLocation.pickupName': { $eq: data.pickup } }, { 'rideDetails.dropoffLocation.dropoffName': { $eq: data.drop } }] })

        const matchedRides = findRide(rides, data)

        // if not then showing near rides for almost these routes
        if (matchedRides.length === 0) {
            const pickupRides = await Ride.find({
                $and: [{ 'userId': { $ne: data.userId } }, {
                    'rideDetails.pickupLocation.coordinates': {
                        $near: {
                            $geometry: {
                                type: "Point",
                                coordinates: pickupCoordinates,
                            },
                            $maxDistance: 50000,
                        }
                    }
                }]
            })

            const dropoffRides = await Ride.find({
                $and: [{ 'userId': { $ne: data.userId } }, {
                    'rideDetails.dropoffLocation.coordinates': {
                        $near: {
                            $geometry: {
                                type: "Point",
                                coordinates: dropoffCoordinates,
                            },
                            $maxDistance: 50000,
                        }
                    }
                }]
            })

            //checking both pickup and dropoff rides whther any ride have these pickup and dropoff location near user's routes
            const matchedRides = pickupRides.filter(pickupRide => {
                return dropoffRides.some(dropoffRide => dropoffRide.rideId === pickupRide.rideId);
            })

            if (matchedRides.length === 0) return res.status(404).send({ message: "Sorry, no exact routes or nearby rides were found for your selected locations.", statusCode: 404 })

            //for finding near best ride according to user's preferences
            const bestRides = findRide(matchedRides, data)

            if (bestRides.length === 0) return res.status(404).send({ message: "Sorry, no rides were found matching your preferred time, date, or budget.", statusCode: 404 })

            const sortedRides = fetchCheapest(bestRides)
            const preferredRides = fetchPreferred(bestRides, data)

            await saveSearched(data, bestRides)

            return res.status(200).send({ message: "Perfect rides matched.", rides: bestRides, cheapest: sortedRides, preferred: preferredRides, found: false, statusCode: 200 })

        }

        const sortedRides = fetchCheapest(matchedRides)
        const preferredRides = fetchPreferred(matchedRides, data)

        await saveSearched(data, matchedRides)

        return res.status(200).send({ message: "Matched Rides Fetched successfully.", rides: matchedRides, cheapest: sortedRides, preferred: preferredRides, found: true, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching rides, Please try again." + err, statusCode: 500 })
    }

})

rideRouter.put('/join-ride', async (req, res) => {
    const { userId, name, photo, seatsBooked, rating, luggage, pet, smoking, paying, rideId, phone } = req.body

    try {

        const user = await Wallet.findOne({ '_id': userId })
        console.log(user)

        if (user.balance.currentBalance < (paying * seatsBooked)) return res.status(404).send({ message: "You don't have enough balance to join this ride. Please add balance to your wallet.", statusCode: 404 })

        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        const updatedSeats = ride.rideDetails.bookedSeats + parseInt(seatsBooked) - 1
        if (updatedSeats > ride.rideDetails.seats) return res.status(404).send({ message: "Not enough seats available.", statusCode: 404 })

        const updatedFare = ride.budget.totalBudget / (updatedSeats + 1.5)

        ride.passengers.forEach(passenger => {
            passenger.paying = Math.round(updatedFare)
        })

        const passengers = [...ride.passengers, { userId, fullname: name, photo, rating, seatsBooked, luggage, pet, smoking, paying: Math.round(updatedFare), phone }]

        await Ride.updateOne(
            { '_id': rideId },
            {
                $inc: { 'rideDetails.bookedSeats': parseInt(seatsBooked) },
                $set: { passengers: passengers, 'budget.current_fare': updatedFare }
            }
        )

        //notification for ride joined
        const notification = {
            _id: uuidv4(),
            userId: userId,
            message: `You have joined a ride of ID #${rideId.slice(-5)}. Note this OTP **${ride.otp}**, This will be used to verify your request before ride starts.`,
            type: 'otpArrived',
            is_read: false,
            reference_url: `/ride-detail/${ride._id}?from=${encodeURIComponent(ride.rideDetails.pickupLocation.pickupName || '')}&long=${ride.rideDetails.pickupLocation.coordinates[0]}&lat=${ride.rideDetails.pickupLocation.coordinates[1]}&to=${encodeURIComponent(ride.rideDetails.dropoffLocation.dropoffName || '')}&dropLong=${ride.rideDetails.dropoffLocation.coordinates[0]}&dropLat=${ride.rideDetails.dropoffLocation.coordinates[1]}&isCheaper=false`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        const notificationForDriver = {
            _id: uuidv4(),
            userId: ride.userId,
            message: `You have a new passenger joining your ride of ID #${userId.slice(-5)}.`,
            type: 'passengerJoined',
            is_read: false,
            reference_url: `/dashboard/manage-rides`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        await User.updateOne({ '_id': userId }, { $push: { 'activeRides': rideId } })
        await Notification.create(notification)
        await Notification.create(notificationForDriver)
        const updatedRide = await Ride.findOne({ '_id': rideId })

        return res.status(200).send({ message: "Ride joined successfully.", data: updatedRide, notification: notification, notificationForDriver: notificationForDriver, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in joining ride, Please try again." + err, statusCode: 500 })
    }
})

//for cancelling ride
rideRouter.put('/cancel-ride', async (req, res) => {
    const { rideId, userId } = req.body

    if (!rideId || !userId) return res.status(404).send({ message: "Ride id or user id not found.", statusCode: 404 })

    try {

        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        const userRide = ride.passengers.find(passenger => passenger.userId === userId)
        const updatedSeats = ride.rideDetails.bookedSeats - (userRide.seatsBooked + 1)
        const updatedFare = ride.budget.totalBudget / (updatedSeats + 1.5)

        ride.passengers = ride.passengers.filter(passenger => passenger.userId !== userId)

        ride.passengers.forEach(passenger => {
            passenger.paying = Math.round(updatedFare)
        })

        await Ride.updateOne({ '_id': rideId }, {
            $set: { passengers: ride.passengers, 'budget.current_fare': updatedFare },
            $inc: { 'rideDetails.bookedSeats': -userRide.seatsBooked }
        })
        await User.updateOne({ '_id': userId }, { $pull: { 'activeRides': rideId }, $push: { 'cancelled_rides': rideId } })

        const updatedRide = await Ride.findOne({ '_id': rideId })

        //notification for ride joined
        const notification = {
            _id: uuidv4(),
            userId: userId,
            message: `You have cancelled a ride of ID #${rideId.slice(-5)}.`,
            type: 'rideCancelled',
            is_read: false,
            reference_url: `/`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        const notificationForDriver = {
            _id: uuidv4(),
            userId: ride.userId,
            message: `Your passenger of ID #${userId} has cancelled your ride of ID #${rideId.slice(-5)}.`,
            type: 'passengerCancelled',
            is_read: false,
            reference_url: `/dashboard/manage-rides`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        await Notification.create(notification)
        await Notification.create(notificationForDriver)
        return res.status(200).send({ message: "Ride cancelled successfully.", data: updatedRide, notification: notification, notificationForDriver: notificationForDriver, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in cancelling ride, Please try again." + err, statusCode: 500 })
    }
})

//updating ride status
rideRouter.put('/update-ride-status', async (req, res) => {
    const { rideId, status } = req.body

    if (!rideId || !status) return res.status(404).send({ message: "Ride id or status not found.", statusCode: 404 })

    try {
        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        await Ride.updateOne({ '_id': rideId }, { $set: { 'status': status } })

        const updatedRide = await Ride.findOne({ '_id': rideId })

        return res.status(200).send({ message: "Ride status updated successfully.", data: updatedRide, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in updating ride status, Please try again." + err, statusCode: 500 })
    }
})

//fetching all active rides
rideRouter.get('/active-rides', async (req, res) => {
    const userId = req.query.userId
    if (!userId) return res.status(404).send({ message: "User id not found.", statusCode: 404 })

    try {
        const rides = await Ride.find({ $and: [{ 'userId': userId }, { $or: [{ 'status': 'waiting' }, { 'status': 'started' }, { 'status': 'ready' }] }] })
        return res.status(200).send({ message: "Active rides fetched successfully.", data: rides, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in fetching active rides, Please try again." + err, statusCode: 500 })
    }
})

rideRouter.put('/update-ride', async (req, res) => {
    const { rideId, status } = req.body

    if (!rideId || !status) return res.status(404).send({ message: "Ride id or status not found.", subline: 'Please provide ride id and status', statusCode: 404 })

    try {
        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        await Ride.updateOne({ '_id': rideId }, { $set: { 'status': status } })

        const updatedRide = await Ride.findOne({ '_id': rideId })

        const notificationsForPassengers = ride.passengers.map((passenger) => {
            return {
                _id: uuidv4(),
                userId: passenger.userId,
                message: status === 'started' ? `The ride of ID #${rideId.slice(-5)} has been started. Please wait and keep yourself ready for the ride.` : status === 'completed' ? `The ride of ID #${rideId.slice(-5)} has been completed. If your payment is still pending, please pay the driver for the ride.` : `The ride of ID #${rideId.slice(-5)} has been cancelled by the driver. Reach out to the driver for more details.`,
                type: status === 'started' ? 'rideStarted' : status === 'completed' ? 'rideCompleted' : 'rideCancelled',
                is_read: false,
                reference_url: status === 'started' ? `/ride-detail/${rideId}?from=${encodeURIComponent(ride.rideDetails.pickupLocation.pickupName || '')}&long=${ride.rideDetails.pickupLocation.coordinates[0]}&lat=${ride.rideDetails.pickupLocation.coordinates[1]}&to=${encodeURIComponent(ride.rideDetails.dropoffLocation.dropoffName || '')}&dropLong=${ride.rideDetails.dropoffLocation.coordinates[0]}&dropLat=${ride.rideDetails.dropoffLocation.coordinates[1]}&isCheaper=false` : `/`,
                createdAt: new Date(),
                updatedAt: new Date(),
            }
        })

        // Save notifications properly
        if (notificationsForPassengers.length > 0) {
            await Promise.all(notificationsForPassengers.map(async (notification) => {
                await Notification.create(notification)
            }))
        }

        if (status === 'cancelled') {
            const cancelledRideData = updatedRide.toObject()
            delete cancelledRideData.__v
            await CancelledRide.create(cancelledRideData)
            await Ride.deleteOne({ '_id': rideId })
        }
        else if (status === 'completed') {
            const completedRideData = updatedRide.toObject()
            delete completedRideData.__v
            await CompletedRide.create(completedRideData)
            await Ride.deleteOne({ '_id': rideId })
        }

        if(status === 'cancelled' || status === 'completed'){
            await User.updateOne({ '_id': ride.userId }, { $pull: { 'ownedRides': rideId } })
        }

        if (status === 'cancelled') {
            await Promise.all(ride.passengers.map(async (passenger) => {
                await User.updateOne({ '_id': passenger.userId }, { $pull: { 'activeRides': rideId }, $push: { 'cancelled_rides': rideId } })
            }))
        }

        return res.status(200).send({ message: status === 'started' ? "You have started the ride successfully." : status === 'completed' ? "You have completed the ride successfully." : "You have cancelled the ride successfully.", subline: status === 'started' ? 'Drive safe! Make sure to follow the route and keep your passenger informed.' : status === 'completed' ? 'You can ask your passenger to pay you for the ride and also for giving a good review.' : 'Drive safe! Make sure to follow the route and keep your passenger informed.', data: updatedRide, notificationsForPassengers: notificationsForPassengers, statusCode: 200 })

    }
    catch (err) {
        return res.status(500).send({ message: "Error in updating ride, Please try again." + err, subline: 'Please try again', statusCode: 500 })
    }
})

//for decline passenger
rideRouter.put('/decline-passenger', async (req, res) => {
    const { rideId, passengerId, declineMessage } = req.body

    if (!declineMessage) return res.status(404).send({ message: "Reason for declining passenger is required.", statusCode: 404 })

    try {
        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        const passengerRide = ride.passengers.find(passenger => passenger.userId === passengerId)

        if (!passengerRide) return res.status(404).send({ message: "Passenger not found.", statusCode: 404 })

        const updatedFare = ride.budget.totalBudget / ((ride.rideDetails.bookedSeats - passengerRide.seatsBooked) + 1.5)

        await Ride.updateOne({ '_id': rideId, 'passengers.userId': passengerId }, { $set: { 'passengers.$.status': 'declined', 'passengers.$.message': declineMessage, 'budget.current_fare': updatedFare }, $inc: { 'rideDetails.bookedSeats': -passengerRide.seatsBooked } })

        await User.updateOne({ '_id': passengerId }, { $pull: { 'activeRides': rideId }, $push: { 'cancelled_rides': rideId } })

        //notification for passenger declined
        const notificationForPassenger = {
            _id: uuidv4(),
            userId: passengerId,
            message: `Driver of ride ID #${rideId.slice(-5)} has declined your request.`,
            type: 'passengerDeclined',
            is_read: false,
            reference_url: `/ride-detail/${ride._id}?from=${encodeURIComponent(ride.rideDetails.pickupLocation.pickupName || '')}&long=${ride.rideDetails.pickupLocation.coordinates[0]}&lat=${ride.rideDetails.pickupLocation.coordinates[1]}&to=${encodeURIComponent(ride.rideDetails.dropoffLocation.dropoffName || '')}&dropLong=${ride.rideDetails.dropoffLocation.coordinates[0]}&dropLat=${ride.rideDetails.dropoffLocation.coordinates[1]}&isCheaper=false`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        const updatedRide = await Ride.findOne({ '_id': rideId })
        await Notification.create(notificationForPassenger)

        return res.status(200).send({ message: "Passenger declined successfully.", ride: updatedRide, notificationForPassenger: notificationForPassenger, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in declining passenger, Please try again." + err, statusCode: 500 })
    }
})

//for verify passenger
rideRouter.post('/verify-passenger', async (req, res) => {
    const { otp, rideId, passengerId } = req.body

    if (otp.length != 4) return res.status(404).send({ message: "OTP is required.", statusCode: 404 })

    try {

        const ride = await Ride.findOne({ '_id': rideId })

        const isMatched = ride.otp === otp

        if (!isMatched) return res.status(404).send({ message: "OTP is incorrect. Please try again.", statusCode: 404 })

        const checking = await Ride.updateOne({ '_id': rideId, 'passengers.userId': passengerId }, { $set: { 'passengers.$.status': 'verified' } })

        const updatedRide = await Ride.findOne({ '_id': rideId })

        return res.status(200).send({ message: "OTP verified successfully.", ride: updatedRide, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in verifying passenger, Please try again." + err, statusCode: 500 })
    }
})

//for dropping passenger
rideRouter.put('/drop-passenger', async (req, res) => {
    const { rideId, passengerId } = req.body

    if (!rideId || !passengerId) return res.status(404).send({ message: "Ride id or passenger id not found.", statusCode: 404 })

    try {
        const ride = await Ride.findOne({ '_id': rideId })

        if (!ride) return res.status(404).send({ message: "Ride not found.", statusCode: 404 })

        const passengerRide = ride.passengers.find(passenger => passenger.userId === passengerId)

        if (!passengerRide) return res.status(404).send({ message: "Passenger not found.", statusCode: 404 })

        await Ride.updateOne({ '_id': rideId, 'passengers.userId': passengerId }, { $set: { 'passengers.$.status': 'dropped' } })

        const paying = passengerRide.paying * passengerRide.seatsBooked

        const notificationForPassenger = {
            _id: rideId + paying + passengerId + ride.userId,
            userId: passengerId,
            message: `You have been dropped off from the ride of ID #${rideId.slice(-5)}. Please click on this notification for sending payment to driver.`,
            type: 'passengerDropped',
            is_read: false,
            reference_url: `/checkout?rideId=${ride._id}&amount=${paying}&by=${passengerRide.userId}&to=${ride.userId}`,
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        await Notification.create(notificationForPassenger)

        //adding pending transaction for driver's owned rides
        const pendingTransactions = {
            _id: uuidv4(),
            rideId: rideId,
            passengerId: passengerId,
            passengerName: passengerRide.fullname,
            amount: paying,
            currency: 'PKR',
            type: 'ride_payment',
            status: 'pending',
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        //pending transaction for passenger's taken rides
        const pendingTransactionsForPassenger = {
            _id: uuidv4(),
            rideId: rideId,
            driverId: ride.userId,
            driverName: ride.driverName,
            amount: paying,
            currency: 'PKR',
            type: 'ride_payment',
            status: 'pending',
            createdAt: new Date(),
            updatedAt: new Date(),
        }

        await Wallet.updateOne({ _id: ride.userId }, { $push: { pending_owned_rides_transactions: pendingTransactions } })
        await Wallet.updateOne({ _id: passengerId }, { $push: { pendingTransactions: pendingTransactionsForPassenger } })
        await User.updateOne({ _id: passengerId }, { $pull: { activeRides: rideId }, $push: { completed_rides: rideId } })

        const updatedRide = await Ride.findOne({ '_id': rideId })

        return res.status(200).send({ message: "Passenger dropped successfully.", ride: updatedRide, notification: notificationForPassenger, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in dropping passenger, Please try again." + err, statusCode: 500 })
    }

})

export default rideRouter