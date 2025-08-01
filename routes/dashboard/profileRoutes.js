import express from 'express';
import { User } from '../../models/user.js';
import path from 'path';
import fs from 'fs';

const profileRouter = express.Router();

profileRouter.get('/cars/brands', async (req, res) => {

    try {
        const filePath = path.join(process.cwd(), 'data', 'carBrands.json')

        const features = fs.readFileSync(filePath, 'utf-8')
        const data = JSON.parse(features)

        return res.status(200).json({ brands: data, message: 'Car brands fetched successfully', statusCode: 200 })
    } catch (err) {
        return res.status(500).json({ message: 'Failed to fetch car brands ' + err.message, statusCode: 500 })
    }
})

profileRouter.get('/cars/models', async (req, res) => {
    const { brand } = req.query;

    try {
        const filePath = path.join(process.cwd(), 'data', 'models.json')

        const features = fs.readFileSync(filePath, 'utf-8')
        const data = JSON.parse(features)

        const models = data.find((br) => br.title.toLowerCase() === brand.toLowerCase())

        return res.status(200).json({ models: models.models, message: 'Car models fetched successfully', statusCode: 200 })
    } catch (err) {
        return res.status(500).json({ message: 'Failed to fetch car models ' + err.message, statusCode: 500 })
    }
})

profileRouter.post('/cars/save-details', async (req, res) => {
    const { brand, model, color, avg_available_seats, userId } = req.body;

    if (!brand || !model || !color || !avg_available_seats) {
        return res.status(400).json({ message: 'All fields are required', statusCode: 400 })
    }

    try {

        const user = await User.findById(userId);

        if (!user) {
            return res.status(400).json({ message: 'User not found', statusCode: 400 })
        }

        await User.updateOne({ _id: userId }, { $set: { 'car_details.brand': brand, 'car_details.model': model, 'car_details.color': color, 'car_details.avg_available_seats': avg_available_seats } })

        return res.status(200).json({ message: 'Car details added successfully', statusCode: 200 })
    } catch (err) {
        return res.status(500).json({ message: 'Failed to add car details ' + err.message, statusCode: 500 })
    }
})

profileRouter.put('/profile-update', async (req, res) => {
    const { fullname, number, photo, userId } = req.body

    console.log(fullname, number, photo, userId)

    if (!fullname || !number || !photo || !userId) {
        return res.status(400).json({ message: 'All fields are required', statusCode: 400 })
    }

    try {
        const user = await User.findById(userId);

        if (!user) {
            return res.status(400).json({ message: 'User not found', statusCode: 400 })
        }

        await User.updateOne({ _id: userId }, { $set: { 'fullname': fullname, 'number': number, 'photo': photo } })

        return res.status(200).json({ message: 'Profile updated successfully', statusCode: 200 })
    } catch (err) {
        return res.status(500).json({ message: 'Failed to update profile ' + err.message, statusCode: 500 })
    }
})

export default profileRouter;