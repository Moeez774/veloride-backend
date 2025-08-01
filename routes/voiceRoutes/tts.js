import express from 'express';
import axios from 'axios';
import { Ride } from '../../models/ride.js';
const ttsRouter = express.Router();
import { wordsToNumbers } from 'words-to-numbers';

const ELEVEN_API_KEY = process.env.ELEVENLABS_API_KEY;
const VOICE_ID = 'aMSt68OGf4xUZAnLpTU8';

ttsRouter.post('/tts', async (req, res) => {
    try {
        const { text } = req.body;
        console.log('Is API key present:', !!process.env.ELEVENLABS_API_KEY);

        const response = await axios.post(
            `https://api.elevenlabs.io/v1/text-to-speech/${VOICE_ID}`,
            {
                text,
                model_id: 'eleven_turbo_v2_5',
                voice_settings: {
                    stability: 0.5,
                    similarity_boost: 0.5,
                },
            },
            {
                headers: {
                    'xi-api-key': ELEVEN_API_KEY,
                    'Content-Type': 'application/json',
                },
                responseType: 'stream',
            }
        );

        res.setHeader('Content-Type', 'audio/mpeg');
        response.data.pipe(res);
    } catch (err) {
        console.error('TTS Error:', {
            message: err.message,
            responseData: err.response?.data,
            status: err.response?.status,
        });
        res.status(500).json({ error: 'Failed to generate speech' + err.message });
    }
});

function findRide(rides, data) {
    const months = {
        january: '01',
        february: '02',
        march: '03',
        april: '04',
        may: '05',
        june: '06',
        july: '07',
        august: '08',
        september: '09',
        october: '10',
        november: '11',
        december: '12',
    };


    const bestRides = rides.filter(ride => {
        //setting up date
        const dateArray = data.date.split(" ")
        const year = dateArray[2]
        const month = months[dateArray[1].toLowerCase()]
        const day = dateArray[0]
        const date = `${year}-${month}-${day}`

        //setting up time
        const timeArray = data.time.split(' ')
        let requestedTime = ''

        if (timeArray[1] === 'a.m.') {
            requestedTime = `${timeArray[0]} AM`
        }
        else if (timeArray[1] === 'p.m.') {
            requestedTime = `${timeArray[0]} PM`
        }

        //setting up price
        const priceArray = data.budget.split(' ')
        const p1 = priceArray[0]
        const p2 = priceArray[1]
        let price = 0

        if (!isNaN(parseInt(p1))) {
            price = parseInt(p1)
        }
        else if (!isNaN(parseInt(p2))) {
            price = parseInt(p2)
        }

        //setting up passengers
        let passengers = parseInt(data.passengers.split(' ')[0])

        if (isNaN(passengers)) {
            passengers = wordsToNumbers(data.passengers.split(' ')[0])
        }

        const ridesRawDate = new Date(ride.rideDetails.date).toISOString().split("T")[0]

        const rideDateArray = ridesRawDate.split("-")
        const rideDate = `${rideDateArray[0]}-${rideDateArray[1]}-${parseInt(rideDateArray[2])+1}`
        const rideTime = `${rideDate} ${ride.rideDetails.time}`
        const preferredTime = `${String(date)} ${requestedTime}`

        //comverting in milliseconds for checking near user's time rides
        const rideDateInMs = new Date(rideTime).getTime()
        const preferredDateInMs = new Date(preferredTime).getTime()

        //appliying conditions for best match
        const withInTimeRange = (rideDateInMs >= preferredDateInMs) && (rideDateInMs - preferredDateInMs <= 86400000)
        const validBudget = Math.round(price * 1.10)
        const activeFare = ride.budget.totalBudget / (ride.rideDetails.bookedSeats + 1.5)
        const withinBudget = activeFare <= validBudget
        const withinSeats = (ride.rideDetails.seats - ride.rideDetails.bookedSeats) >= passengers
        const isNotDriver = ride.userId !== data.userId

        return (withInTimeRange && withinBudget && withinSeats && isNotDriver && ride.status === 'waiting') || ride.passengers.some(passenger => passenger.userId === data.userId)
    })

    return bestRides
}

//for fetching cheapest rides
function fetchCheapest(rides) {
    let sortedRides = rides.filter(ride => ride)
    sortedRides.sort((a, b) => a.budget.totalBudget - b.budget.totalBudget)

    const cheapestRides = sortedRides.length / 2

    const allCheapestRides = sortedRides.filter((ride, index) => {
        return sortedRides.length === 1 || index + 1 <= cheapestRides;
    })
    return allCheapestRides
}

//finding ride by voice
ttsRouter.post('/find-ride-by-voice', async (req, res) => {
    const { pickup, dropoff, date, time, passengers, vehicleType, budget, userId } = req.body;


    if (!pickup || !dropoff || !date || !time || !passengers || !vehicleType || !budget) {
        return res.status(400).json({ error: 'All fields are required' });
    }

    try {

        const pickupCoordinates = [pickup.coordinates.long, pickup.coordinates.lat]
        const dropoffCoordinates = [dropoff.coordinates.long, dropoff.coordinates.lat]

        const matchedRides = await Ride.find({ $and: [{ 'userId': { $ne: userId } }, { 'rideDetails.pickupLocation.pickupName': { $eq: pickup.name } }, { 'rideDetails.dropoffLocation.dropoffName': { $eq: dropoff.name } }] })

        const requestRide = {
            pickup: pickup.name,
            dropoff: dropoff.name,
            date,
            time,
            passengers,
            vehicleType,
            budget,
        }

        const foundRides = findRide(matchedRides, requestRide)

        if (foundRides.length === 0) {
            const pickupRides = await Ride.find({
                $and: [{ 'userId': { $ne: userId } }, {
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
                $and: [{ 'userId': { $ne: userId } }, {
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

            if (matchedRides.length === 0) return res.status(404).send({ message: "Oops! We couldn't find any rides matching your preferences. You can try again after some time in case if any rides will be available.", statusCode: 404 })

            //for finding near best ride according to user's preferences
            const bestRides = findRide(matchedRides, requestRide)

            if (bestRides.length === 0) return res.status(404).send({ message: "Sorry, no rides were found matching your preferred time, date, or budget.", statusCode: 404 })

            const sortedRides = fetchCheapest(bestRides)

            return res.status(200).send({ message: "We couldn't find any rides matching your preferences but we have found some rides close to your selected locations. Please wait while we redirect you to the ride page.", rides: bestRides, cheapest: sortedRides, preferred: [], found: false, statusCode: 200 })

        }

        const sortedRides = fetchCheapest(matchedRides)

        return res.status(200).send({ message: "Great we have found some rides for you. Please wait while we redirect you to the ride page.", rides: matchedRides, cheapest: sortedRides, preferred: [], found: true, statusCode: 200 })

    } catch (err) {
        return res.status(500).json({ error: 'Failed to find ride' + err.message });
    }

})

export default ttsRouter;
