import { Router } from "express";
import { connectDB } from '../ConnectDB.js';
import { User } from "../models/user.js";
import bcryptjs from 'bcryptjs';
import { SignJWT } from "jose";
import { jwtVerify } from 'jose';
import { Wallet } from "../models/wallet.js"
import { Notification } from "../models/notification.js"
import { v4 as uuidv4 } from 'uuid';

const router = Router()

connectDB()

router.post('/sign-up', async (req, res) => {
    const { _id, fullname, email, pass, number, city, photo, role, isProvider, rating, gender } = req.body;

    // Validate if any field is empty
    if (!fullname || !email || !pass || !number || !city) {
        return res.status(400).send({ message: "Please fill in all the required fields.", statusCode: 400 })
    }

    if (!email.endsWith("@gmail.com")) return res.status(404).send({ message: "Invalid email address.", statusCode: 404 })

    // Check if user with the same email exists
    const user = await User.findOne({ $and: [{ 'email': email }, { 'isProvider': false }] });

    if (!user) {
        try {
            const hashedPass = await bcryptjs.hash(pass, 10);
            const newUser = new User({ _id, fullname, email, pass: hashedPass, number, city, photo, role, isProvider, rating, gender, contacts: [], activeRides: [] });
            await newUser.save()

            //Welcome notification
            const welcomeNotification = new Notification({
                _id: uuidv4(),
                userId: _id,
                message: "Welcome to Veloride! Your smart carpooling journey starts now. Let’s move smarter, save more, and make every trip count.",
                type: "welcome",
                is_read: false,
                reference_url: `/`,
                createdAt: new Date(),
                updatedAt: new Date(),
            })

            await welcomeNotification.save()

            const key = new TextEncoder().encode(process.env.SECRET_KEY)

            const token = await new SignJWT({ _id: _id })
                .setProtectedHeader({ alg: 'HS256' })
                .setExpirationTime('1d')
                .sign(key)

            res.cookie('veloride_token', token, {
                httpOnly: false,
                secure: process.env.NODE_ENV === 'production',
                sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
                maxAge: 604800000, // 7 days
                path: '/'
            })

            const currentDate = new Date(Date.now());
            const monthName = currentDate.toLocaleString('default', { month: 'long' });
            const year = currentDate.getFullYear()

            const monthlyStats = [{
                year: year,
                month: monthName,
                earned: 0,
                spent: 0,
                percentage: 0,
                percentageChange: 0
            }]

            //adding cuurentMonth in monthlyEarnings and spents
            const monthlySpent = [
                {
                    year: year,
                    month: monthName,
                    spent: 0,
                    percentage: 0,
                    percentageChange: 0
                }
            ]

            const monthlyEarnings = [
                {
                    year: year,
                    month: monthName,
                    earned: 0,
                    percentage: 0,
                    percentageChange: 0
                }
            ]

            const wallet = new Wallet({
                _id,
                monthlyStats,
                monthlySpent,
                monthlyEarnings
            })
            await wallet.save()

            return res.status(200).send({ message: "Signed up successfully", token: token, statusCode: 200 });

        } catch (err) {
            return res.status(500).send({ message: "Error signing up, Please try again." + err, statusCode: 500 });
        }

    } else {
        return res.status(409).send({ message: "This email is already registered. Please sign in.", statusCode: 409 });
    }
})

// api for sign in
router.post('/sign-in', async (req, res) => {
    const { email, pass, remember } = req.body;

    // Validate if any field is empty
    if (email === '' || pass === '') {
        return res.status(400).send({ message: "Please fill in all the required fields.", statusCode: 400 })
    }

    if (!email.endsWith("@gmail.com")) return res.status(404).send({ message: "Invalid email address.", statusCode: 404 })

    // Check if user with the same email exists
    const user = await User.findOne({ $and: [{ 'email': email }, { 'isProvider': false }] });

    if (user) {
        const _id = user._id
        try {
            const isMatched = await bcryptjs.compare(pass, user.pass)

            if (isMatched) {

                // Set cookie for user's who choose to stay remember
                if (remember) {
                    const key = new TextEncoder().encode(process.env.SECRET_KEY)

                    const token = await new SignJWT({ _id: _id })
                        .setProtectedHeader({ alg: 'HS256' })
                        .sign(key)

                    // Set cookie
                    res.cookie('veloride_token', token, {
                        httpOnly: false,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
                        path: '/'
                    })
                    return res.status(200).send({ message: "Signed in successfully", token: token, statusCode: 200 })
                }

                // for user's whc didn't choose to be remember
                else {
                    const key = new TextEncoder().encode(process.env.SECRET_KEY)

                    const token = await new SignJWT({ _id: _id })
                        .setProtectedHeader({ alg: 'HS256' })
                        .setExpirationTime('1d')
                        .sign(key)

                    // Set cookie
                    res.cookie('veloride_token', token, {
                        httpOnly: false,
                        secure: process.env.NODE_ENV === 'production',
                        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
                        maxAge: 604800000, // 7 days
                        path: '/'
                    })
                    return res.status(200).send({ message: "Signed in successfully", token: token, statusCode: 200 })
                }

            }
            else {
                return res.status(404).send({ message: "The password is incorrect. Please try again.", statusCode: 404 })
            }

        } catch (err) {
            return res.status(500).send({ message: "Error signing in, Please try again." + err, statusCode: 500 });
        }

    } else {
        return res.status(409).send({ message: "No account found with this email. Please try again or sign up.", statusCode: 409 });
    }
})

// api for authrizing user if token is valid
router.get('/auth', async (req, res) => {
    const cookie = req.cookies?.veloride_token;

    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 });
    }

    try {
        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        return res.status(200).send({
            message: "Authorization completed successfully",
            statusCode: 200,
            userId: payload._id
        })

    } catch (err) {
        return res.status(403).send({
            message: "Invalid or expired token. Please sign in again.",
            statusCode: 403
        })
    }
})

// for getting user's data
router.get('/user-data', async (req, res) => {
    const cookie = req.cookies?.veloride_token;

    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 });
    }

    try {
        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        const user = await User.findOne({ '_id': payload._id })

        if (!user) {
            return res.status(404).send({ message: "User not found.", statusCode: 404 })
        }

        const userData = {
            _id: user._id,
            fullname: user.fullname,
            number: user.number,
            city: user.city,
            photo: user.photo,
            role: user.role,
            isProvider: user.isProvider,
            rating: user.rating,
            gender: user.gender,
            activeRides: user.activeRides,
            ownedRides: user.ownedRides,
            email: user.email,
            contacts: user.contacts,
            car_details: user.car_details,
            reviews: user.reviews,
            createdAt: user.createdAt,
        }

        return res.status(200).send({ message: "Fetched", data: userData, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "Error in fetching user's data", statusCode: 500 })
    }
})


router.get('/log-out', async (req, res) => {


    try {
        const token = req.cookies?.veloride_token
        res.cookie('veloride_token', token, {
            httpOnly: false,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
            path: '/',
            expires: new Date(0),
        })

        return res.status(200).send({ message: "Logged out successfully", statusCode: 200 })
    }
    catch (err) {
        return res.status(500).send({ message: "Error logging out, Please try again.", statusCode: 500 })
    }

})

router.post('/providers-sign-in', async (req, res) => {
    const { _id, fullname, email, pass, number, city, photo, role, isProvider, rating, gender } = req.body

    // Check if user with the same email exists
    const user = await User.findOne({ '_id': _id });

    try {
        if (!user) {

            // for validating phone number
            if (number === '' || city === '') return res.status(400).send({ message: "Please fill in all the required fields.", statusCode: 400 })

            const newUser = new User({ _id, fullname, email, pass: pass, number, city, photo, role, isProvider, rating, gender, contacts: [], activeRides: [] });
            await newUser.save()

            const currentDate = new Date(Date.now());
            const monthName = currentDate.toLocaleString('default', { month: 'long' });
            const year = currentDate.getFullYear()

            const welcomeNotification = new Notification({
                _id: uuidv4(),
                userId: _id,
                message: "Welcome to Veloride! Your smart carpooling journey starts now. Let’s move smarter, save more, and make every trip count.",
                type: "welcome",
                is_read: false,
                reference_url: `/`,
                createdAt: new Date(),
                updatedAt: new Date(),
            })

            await welcomeNotification.save()

            const monthlyStats = [{
                year: year,
                month: monthName,
                earned: 0,
                spent: 0,
                percentage: 0,
                percentageChange: 0
            }]

            //adding cuurentMonth in monthlyEarnings and spents
            const monthlySpent = [
                {
                    year: year,
                    month: monthName,
                    spent: 0,
                    percentage: 0,
                    percentageChange: 0
                }
            ]

            const monthlyEarnings = [
                {
                    year: year,
                    month: monthName,
                    earned: 0,
                    percentage: 0,
                    percentageChange: 0
                }
            ]

            const wallet = new Wallet({
                _id,
                monthlyStats,
                monthlySpent,
                monthlyEarnings
            })
            await wallet.save()
        }

        // key for saving token in cookies
        const key = new TextEncoder().encode(process.env.SECRET_KEY)

        const token = await new SignJWT({ _id: _id })
            .setProtectedHeader({ alg: 'HS256' })
            .setExpirationTime('1d')
            .sign(key)

        res.cookie('veloride_token', token, {
            httpOnly: false,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
            maxAge: 604800000, //set for 7 days
            path: '/'
        })

        return res.status(200).send({ message: "Signed in successfully", token: token, statusCode: 200 });

    } catch (err) {
        return res.status(500).send({ message: "Error signing in, Please try again." + err, statusCode: 500 });
    }
})

// for checking user exist or not with specfic information
router.get('/check-user', async (req, res) => {
    const { id } = req.query

    if (!id) return res.status(404).send({ message: "Please provide Id for fetching user's data.", statusCode: 404 })

    try {

        const data = await User.findOne({ '_id': id })

        if (!data) return res.status(404).send({ message: "User not found.", statusCode: 404 })

        const user = {
            _id: data._id,
            fullname: data.fullname,
            number: data.number,
            city: data.city,
            email: data.email,
            photo: data.photo,
            role: data.role,
            isProvider: data.isProvider,
            contacts: data.contacts,
            rating: data.rating,
            gender: data.gender,
            activeRides: data.activeRides,
            ownedRides: data.ownedRides,
            car_details: data.car_details,
            reviews: data.reviews,
            createdAt: data.createdAt,
        }

        return res.status(200).send({ message: "Checked", user: user, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error checking user's existence.", statusCode: 500 })
    }
})

// for reseting password
router.put('/reset-password', async (req, res) => {
    const { email, newPassword } = req.body

    try {
        if (email === '' || newPassword === '') return res.status(404).send({ message: "Please fill out all fields.", statusCode: 404 })

        if (!email.endsWith("@gmail.com")) return res.status(404).send({ message: "Invalid email address.", statusCode: 404 })

        if (newPassword.length < 4) return res.status(404).send({ message: "Password is too short. Please try strong password.", statusCode: 404 })

        const user = await User.findOne({ $and: [{ 'email': email }, { 'isProvider': false }] })

        if (user) {

            const hashedPass = await bcryptjs.hash(newPassword, 10)

            await User.updateOne({ $and: [{ 'email': email }, { 'isProvider': false }] }, { $set: { 'pass': hashedPass } })

            return res.status(200).send({ message: "Password changed successfully. Now you can sign in again.", statusCode: 200 })
        }
        else {
            return res.status(404).send({ message: "No account found with this email. Please try again or sign up.", statusCode: 404 })
        }

    } catch (err) {
        return res.status(500).send({ message: "Error resetting password, Please try again.", statusCode: 500 })
    }
})

//for checking user existance with provided email
router.post('/user-existance', async (req, res) => {
    const { email } = req.body

    if (!email.endsWith("@gmail.com")) return res.status(404).send({ message: "Invalid email address.", statusCode: 404 })

    try {

        const user = await User.findOne({ $and: [{ 'email': email }, { 'isProvider': false }] })

        if (user != null) return res.status(400).send({ message: "User with same email address already exist.", statusCode: 400 })

        return res.status(200).send({ message: "Checked successfully.", statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Internal error happened, Please try again." + err, statusCode: 500 })
    }
})

router.delete('/delete-account', async (req, res) => {
    const { id } = req.query

    if (!id) return res.status(404).send({ message: "Invalid user id", statusCode: 404 })

    try {

        const token = req.cookies?.veloride_token
        res.cookie('veloride_token', token, {
            httpOnly: false,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
            path: '/',
            expires: new Date(0),
        })
        await User.deleteOne({ '_id': id })
        await Wallet.deleteOne({ '_id': id })

        return res.status(200).send({ message: 'Your account deleted successfully', statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "An error occured", statusCode: 500 })
    }
})

//for fetching other user data
router.get('/other-user-data', async (req, res) => {
    const { id } = req.query

    if (!id) return res.status(404).send({ message: "Invalid user id", statusCode: 404 })

    try {

    } catch (err) {
        return res.status(500).send({ message: "An error occured", statusCode: 500 })
    }
})

// for fetching all users
router.get('/all-users', async (req, res) => {
    const { search, userId } = req.query
    try {
        let users = []
        if (search) {
            users = await User.find({ $or: [{ 'fullname': { $regex: search, $options: 'i' } }, { 'number': { $regex: search, $options: 'i' } }, { 'city': { $regex: search, $options: 'i' } }], '_id': { $ne: userId } })
        } else {
            users = await User.find({ '_id': { $ne: userId } }).limit(10)
        }

        const usersData = users.map(user => {
            return {
                _id: user._id,
                fullname: user.fullname,
                number: user.number,
                city: user.city,
                photo: user.photo,
            }
        })

        return res.status(200).send({ message: "Fetched", users: usersData, statusCode: 200 })
    } catch (err) {
        return res.status(500).send({ message: "An error occured", statusCode: 500 })
    }
})

export default router;