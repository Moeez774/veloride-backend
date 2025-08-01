import express from 'express'
import http from 'http'
import cors from 'cors'
import router from './routes/userRoutes.js'
import cookieParser from 'cookie-parser'
import dataRouter from './routes/dataRoutes.js'
import rideRouter from './routes/ridesRoutes.js'
import { connectDB } from './ConnectDB.js'
import { User } from './models/user.js'
import { Server } from 'socket.io'
import messageRouter from './routes/messageRoutes.js'
import savedRoutes from './routes/savedRoutes.js'
import fileRouter from './routes/uploadFilesRoutes/uploadFile.js'
import walletRouter from './routes/walletRoutes.js'
import notificationRouter from './routes/notifications.js'
import disputeRouter from './routes/disputeRoutes.js'
import ttsRouter from './routes/voiceRoutes/tts.js'
import profileRouter from './routes/dashboard/profileRoutes.js'
import upcomingRidesRouter from './routes/dashboard/rides/upcoming_rides_routes.js'
import completedRidesRouter from './routes/dashboard/rides/completed_rides_routes.js'
import cancelledRidesRouter from './routes/dashboard/rides/cancelled_rides_routes.js'
import refundRouter from './routes/dashboard/refundRoutes.js'

const app = express();

app.use(cors({
    origin: process.env.FRONTEND_URL,
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true
}))

app.use(express.json());

const server = http.createServer(app)

connectDB()

app.use(express.json())
app.use(cookieParser())
app.use('/users', router)
app.use('/data', dataRouter)
app.use('/rides', rideRouter)
app.use('/notifications', notificationRouter)
app.use('/messages', messageRouter)
app.use('/files', fileRouter)
app.use('/disputes', disputeRouter)
app.use('/saved-routes', savedRoutes)
app.use('/voice', ttsRouter)
app.use("/wallets", walletRouter);
app.use('/profile', profileRouter)
app.use('/upcomings', upcomingRidesRouter)
app.use('/completed', completedRidesRouter)
app.use('/cancelled', cancelledRidesRouter)
app.use('/refunds', refundRouter)

// asigning methods and port from where method will get
const io = new Server(server, {
    cors: {
        origin: process.env.FRONTEND_URL,
        methods: ["GET", "POST"],
        credentials: true
    },
    allowEIO3: true,
    transports: ['websocket', 'polling']
})

// connecting and detecting by socket.io
io.on("connection", async (socket) => {

    // Emit to the connected client
    socket.emit("onConnection", `User with ID ${socket.id} has connected.`)

    socket.on('request', (data) => {
        socket.broadcast.emit('userRequest', 'Give data to user')
    })

    // Receiving driver info and broadcasting to all clients
    socket.on('avl.driver', ({ userId, location }) => {
        socket.broadcast.emit('available_drivers', { userId: userId, location: location })
    })

    // for detecting driver movement
    socket.on('driverMoved', ({ userId, location }) => {
        socket.broadcast.emit("driverLocationChanged", { userId: userId, location: location })
    })

    socket.on('passengerMoved', ({ userId, location }) => {
        socket.broadcast.emit('passengerMoved', { userId, location })
    })

    // joining user to chat Room
    socket.on('joinRoom', (chat_id) => {
        socket.join(chat_id)
    })

    //sending message to spefici user who is present in room
    socket.on("newMessage", (data) => {
        io.to(data.chat_id).emit("message-sent", data.data)
        socket.to(data.chat_id).emit("unRead-message", data.data)
    })

    // for handling live typing
    socket.on("typing", (chat_id) => {
        socket.to(chat_id).emit("typing", (chat_id))
    })

    socket.on("stopTyping", (chat_id) => {
        socket.to(chat_id).emit("stopTyping", (chat_id))
    })

    //for adding contact in real time
    socket.on("add-contact", (data) => {
        io.emit("add-contact", data)
    })

    socket.on("join-ride", (rideId) => {
        socket.join(rideId)
    })

    socket.on("ride-joined", ({ ride, notificationForDriver }) => {
        socket.to(ride._id).emit("ride-joined", { ride: ride, notificationForDriver })
    })

    socket.on("ride-cancelled", ({ ride, notificationForDriver }) => {
        socket.to(ride._id).emit("ride-cancelled", { ride: ride, notificationForDriver: notificationForDriver })
    })

    socket.on('join-passengers', (rideId) => {
        const joinPassenger = async () => {
            try {
                const users = await User.find({ 'activeRides': rideId })
                if (users.length === 0) return
                users.forEach(user => {
                    socket.join(rideId)
                    socket.to(rideId).emit('get-join-passengers', { userId: user._id, rideId })
                })
            } catch (error) {
                console.error('Error finding users with active ride:', error)
                return
            }
        }
        joinPassenger()
    })

    socket.on('provide-location', ({ location, rideId, userId }) => {
        socket.to(rideId).emit('provide-location', { location, rideId, userId })
    })

    //for start ride
    socket.on('ride-updated', ({ ride, rideId }) => {
        socket.to(rideId).emit('ride-updated', { ride: ride, rideId: rideId })
    })

    //for sending message to passenger
    socket.on('passenger-declined', ({ rideId, passengerId, declineMessage, ride, notificationForPassenger }) => {
        socket.to(rideId).emit('passenger-declined', { rideId, passengerId, declineMessage, ride, notificationForPassenger })

    })

    socket.on('ride-updated-by-driver', ({ ride, rideId, notificationsForPassengers }) => {
        socket.to(rideId).emit('ride-updated-by-driver', { ride, rideId, notificationsForPassengers })
    })

    socket.on('passenger-dropped-off', ({ rideId, passengerId, ride, notification }) => {
        socket.to(rideId).emit('global-passenger-dropped-off', { rideId, passengerId, ride, notification })
        socket.to(rideId).emit('passenger-dropped-off', { rideId, passengerId, ride, notification })
    })

    socket.on("disconnect-from-ride", ({ rideId }) => {
        socket.leave(rideId)
    })

    socket.on("join-room", ({ roomId }) => {
        socket.join(roomId)
    })

    socket.on('leave-room', ({ roomId }) => {
        socket.leave(roomId)
    })

})

app.get('/', (req, res) => {
    res.send("Hello")
})

const PORT = 4000
server.listen(PORT, () => {
    console.log(`Server is listening on ${PORT} port`)
})