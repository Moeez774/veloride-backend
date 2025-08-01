import { Router } from 'express'
import { jwtVerify } from 'jose';
import { Notification } from '../models/notification.js'
const notificationRouter = Router()

notificationRouter.get('/', async (req, res) => {
    const cookie = req.cookies?.token;

    // Return if cookie is not present meaning the user is not logged in
    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 });
    }

    try {
        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        const notifications = await Notification.find({ userId: payload._id })

        res.status(200).send({ notifications: notifications.reverse(), message: "Notifications fetched successfully", statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error fetching notifications" + err, statusCode: 500 })
    }
})

//for reading notifications
notificationRouter.put('/read', async (req, res) => {
    const notificationId = req.query.id

    if (!notificationId) {
        return res.status(404).send({ message: "Notification ID not found", statusCode: 404 })
    }

    try {
        const notification = await Notification.findByIdAndUpdate(notificationId, { is_read: true })
        res.status(200).send({ message: "Notification read successfully", statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error reading notification" + err, statusCode: 500 })
    }
})

//for reading all notifications
notificationRouter.put('/read/all', async (req, res) => {
    const cookie = req.cookies?.token;

    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 })
    }

    try {
        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        const notifications = await Notification.updateMany({ userId: payload._id }, { is_read: true })
        res.status(200).send({ message: "All notifications read successfully", statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error reading all notifications" + err, statusCode: 500 })
    }
})

//for delete notification
notificationRouter.delete('/delete', async (req, res) => {
    const notificationId = req.query.id

    if (!notificationId) {
        return res.status(404).send({ message: "Notification ID not found", statusCode: 404 })
    }

    try {
        const notification = await Notification.findByIdAndDelete(notificationId)
        res.status(200).send({ message: "Notification deleted successfully", statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error deleting notification" + err, statusCode: 500 })
    }
})


export default notificationRouter
