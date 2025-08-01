import { Router } from 'express'
import bodyParser from 'body-parser'
import { Wallet } from "../models/wallet.js"
import { v4 as uuidv4 } from 'uuid'
import { Notification } from "../models/notification.js"
import { jwtVerify } from 'jose';
import { Payment } from '../models/payment.js'
import { Safepay } from '@sfpy/node-sdk'

const walletRouter = Router()

const safepay = new Safepay({
    environment: "sandbox",
    apiKey: process.env.SAFEPAY_PUBLIC_KEY,
    v1Secret: process.env.SAFEPAY_SECRET_KEY,
    webhookSecret: process.env.SAFEPAY_WEBHOOK_SECRET
});

const BASE_URL = 'https://sandbox.api.getsafepay.com';
const SAFEPAY_SECRET = process.env.SAFEPAY_SECRET_KEY;

walletRouter.post('/payment-success', bodyParser.raw({ type: 'application/json' }), async (req, res) => {

    try {
        const isValid = safepay.verify.webhook(req)

        if (!isValid) {
            console.log("Invalid signature");
            return res.status(403).send("Invalid signature");
        }

        let payload;
        if (Buffer.isBuffer(req.body)) {
            payload = JSON.parse(req.body.toString());
        } else if (typeof req.body === 'object') {
            payload = req.body;
        } else {
            throw new Error("Unknown body format");
        }

        const obj = payload.data

        const data = {
            _id: obj.notification.tracker,
            type: obj.type,
            fee: parseInt(obj.notification.fee),
            received: parseInt(obj.notification.net),
            user: obj.notification.user,
            email: obj.notification.user,
            status: obj.notification.state,
            amount: parseInt(obj.notification.amount),
            currency: obj.notification.currency,
            created_at: obj.created_at
        }

        await Payment.create(data)

        res.status(200).send("Payment received");
    } catch (err) {
        console.error("Webhook error:", err.message);
        res.status(500).send("Server error");
    }
});


walletRouter.post("/create-order", async (req, res) => {
    const { amount, userId, receiverId, type, spendingCategory, initialAmount, method } = req.body

    try {
        const { token } = await safepay.payments.create({
            amount: amount,
            currency: "PKR"
        });

        const url = safepay.checkout.create({
            token,
            orderId: "order_" + Date.now(),
            source: "Veloride",
            redirectUrl: `${process.env.FRONTEND_URL}/payment-status/${userId}-${receiverId}-${type}-${spendingCategory}-${initialAmount}-${method}`,
            cancelUrl: `${process.env.FRONTEND_URL}/dashboard?page=wallet`,
            webhooks: true
        });

        res.json({ redirectUrl: url });
    } catch (err) {
        console.error("Safepay error:", err);
        res.status(500).json({ error: "Failed to create payment" });
    }
})

walletRouter.post("/add-money", async (req, res) => {
    const { amount, userId, type } = req.body

    try {
        const { token } = await safepay.payments.create({
            amount: amount,
            currency: "PKR"
        });

        const url = safepay.checkout.create({
            token,
            orderId: "order_" + Date.now(),
            source: "Veloride",
            redirectUrl: `${process.env.FRONTEND_URL}/payment-status/${userId}-${type}`,
            cancelUrl: `${process.env.FRONTEND_URL}/dashboard?page=wallet`,
            webhooks: true
        });

        res.json({ redirectUrl: url });
    } catch (err) {
        console.error("Safepay error:", err);
        res.status(500).json({ error: "Failed to create payment" });
    }
})


walletRouter.get('/get-wallet-details', async (req, res) => {
    const { id } = req.query

    if (!id) return res.status(404).send({ message: "User ID is required", statusCode: 404 })
    try {

        const wallet = await Wallet.findOne({ '_id': id }).lean()

        if (!wallet) return res.status(404).send({ message: "Wallet not found", statusCode: 404 })

        const data = {
            ...wallet,
            transactions: wallet.transactions.reverse()
        }

        return res.status(200).send({ message: "Wallet details fetched successfully", statusCode: 200, data: data })

    } catch (err) {
        return res.status(500).send({ message: "Internal Server Error", statusCode: 500, error: err })
    }
})

walletRouter.post('/add-payment-method', async (req, res) => {
    const { newMethod, _id } = req.body

    if (!newMethod) return res.status(404).send({ message: "New method is required", statusCode: 404 })

    try {
        if (!newMethod.accountNumber || !newMethod.holderName) {
            return res.status(400).send({
                message: "Payment method must include Account holder name and Account number",
                statusCode: 400
            })
        }

        await Wallet.findByIdAndUpdate(
            _id,
            { $push: { linkedMethods: newMethod } },
            { new: true }
        )

        return res.status(200).send({ message: "Payment method added successfully", statusCode: 200 })

    } catch (err) {
        return res.status(500).send({
            message: "Failed to add payment method" + err,
            statusCode: 500,
            error: err.message
        })
    }
})

//for comparing percentage of current month with previous month
function comparePercentage(currentMonth, previousMonth) {
    // This function compares the percentage change between current and previous month.
    // It works for both spending (negative values) and earning (positive values).

    // Spending case: negative values (e.g., -107% spent)
    // - Positive result → spent more this month
    // - Negative result → spent less this month

    // Earning case: positive values (e.g., +100% earned)
    // - Positive result → earned more this month
    // - Negative result → earned less this month

    if (!previousMonth || previousMonth === 0) return Math.abs(currentMonth)

    const difference = Number(currentMonth) - Number(previousMonth)

    const percentageDifference = (difference / Number(previousMonth)) * 100

    return percentageDifference
}

async function updateWallet(senderId, receiverId, amount, type, spendingCategory, initialAmount, id, method, notificationId) {
    const senderWallet = await Wallet.findOne({ '_id': senderId })
    const receiverWallet = await Wallet.findOne({ '_id': receiverId })

    if (!senderWallet || !receiverWallet) return res.status(404).send({ message: "Wallet not found", statusCode: 404 })

    if (senderWallet.balance.currentBalance < amount) return res.status(400).send({ message: "Insufficient balance, Please add money to your wallet.", statusCode: 400 })

    const parcentageChange = ((senderWallet.balance.currentBalance - amount) / senderWallet.balance.currentBalance) * 100

    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().toLocaleString('default', { month: 'long' })

    let foundMatchStats = false

    const updatedMonthlyStats = senderWallet.monthlyStats.map((stat, index) => {
        const plainStat = stat.toObject ? stat.toObject() : stat
        if (plainStat.year === currentYear && plainStat.month === currentMonth) {
            foundMatchStats = true

            const previousMonthData = index > 0 ? senderWallet.monthlyStats[index - 1] : { percentage: 0 }

            const newPercentage = Number(stat.percentage) + (Number(parcentageChange) - 100)

            const updatedPercentage = comparePercentage(newPercentage, previousMonthData.percentage)

            return {
                ...plainStat,
                percentage: newPercentage,
                spent: Number(stat.spent) + Number(amount),
                percentageChange: updatedPercentage
            }
        }
        return plainStat
    })

    if (!foundMatchStats) {
        updatedMonthlyStats.push({
            year: currentYear,
            month: currentMonth,
            spent: amount,
            earned: 0,
            percentage: parcentageChange - 100,
            percentageChange: comparePercentage(parcentageChange - 100, senderWallet.monthlyStats[senderWallet.monthlyStats.length - 2].percentage)
        })
    }

    let foundMatchSpent = false

    const updatedMonthlySpent = senderWallet.monthlySpent.map((stat, index) => {
        const plainStat = stat.toObject ? stat.toObject() : stat
        if (plainStat.year === currentYear && plainStat.month === currentMonth) {
            foundMatchSpent = true

            const previousMonthData = index > 0 ? senderWallet.monthlySpent[index - 1] : { percentage: 0 }

            const newPercentage = Number(stat.percentage) + (Number(parcentageChange) - 100)

            const updatedPercentage = comparePercentage(newPercentage, previousMonthData.percentage)
            return {
                ...plainStat,
                percentage: newPercentage,
                spent: Number(stat.spent) + Number(amount),
                percentageChange: updatedPercentage
            }
        }
        return plainStat
    })

    if (!foundMatchSpent) {
        updatedMonthlySpent.push({
            year: currentYear,
            month: currentMonth,
            spent: amount,
            percentage: Number(parcentageChange) - 100,
            percentageChange: comparePercentage(Number(parcentageChange) - 100, senderWallet.monthlySpent[senderWallet.monthlySpent.length - 2].percentage)
        })
    }

    //updating sender wallet
    await Wallet.updateOne({ '_id': senderId }, {
        $set: {
            balance: {
                initialBalance: senderWallet.balance.currentBalance,
                currentBalance: senderWallet.balance.currentBalance - amount,
                percentageChange: parcentageChange - 100
            },
            totalSpent: senderWallet.totalSpent + amount,
            spendings: {
                ...senderWallet.spendings,
                [spendingCategory]: Number(senderWallet.spendings[spendingCategory]) + Number(initialAmount),
                "tips": Number(senderWallet.spendings.tips) + (Number(amount) - Number(initialAmount))
            },
            monthlyStats: updatedMonthlyStats,
            monthlySpent: updatedMonthlySpent
        },
        $pull: {
            pendingTransactions: {
                rideId: id ? id : ""
            }
        },
        $push: {
            transactions: {
                _id: uuidv4().slice(-5),
                type: type,
                senderId: senderId,
                receiverId: receiverId,
                transactionId: id ? id : uuidv4().slice(-5),
                date: new Date(),
                amount: amount,
                status: 'completed',
                method: method,
                invoiceUrl: "nothing",
                description: id ? "Payment for ride " + id : "Payment for transfer"
            }
        }
    })

    //updating receiver wallet

    const receiverPercentageChange = ((receiverWallet.balance.currentBalance + amount) / receiverWallet.balance.currentBalance) * 100

    let foundMatchStats2 = false

    const monthlyStats = receiverWallet.monthlyStats.map((stat, index) => {
        const plainStat = stat.toObject ? stat.toObject() : stat
        if (plainStat.year === currentYear && plainStat.month === currentMonth) {
            foundMatchStats2 = true

            const previousMonthData = index > 0 ? receiverWallet.monthlyStats[index - 1] : { percentage: 0 }

            const newPercentage = Number(stat.percentage) + (Number(receiverPercentageChange) - 100)

            const updatedPercentage = comparePercentage(newPercentage, previousMonthData.percentage)

            return {
                ...plainStat,
                percentage: newPercentage,
                earned: Number(plainStat.earned) + Number(amount),
                percentageChange: updatedPercentage
            }
        }
        return plainStat
    })

    if (!foundMatchStats2) {
        monthlyStats.push({
            year: currentYear,
            month: currentMonth,
            earned: amount,
            spent: 0,
            percentage: Number(receiverPercentageChange) - 100,
            percentageChange: comparePercentage(Number(receiverPercentageChange) - 100, receiverWallet.monthlyStats[receiverWallet.monthlyStats.length - 2].percentage)
        })
    }

    let foundMatchEarned = false

    const updatedMonthlyEarned = receiverWallet.monthlyEarnings.map((stat, index) => {
        const plainStat = stat.toObject ? stat.toObject() : stat
        if (plainStat.year === currentYear && plainStat.month === currentMonth) {
            foundMatchEarned = true

            const previousMonthData = index > 0 ? receiverWallet.monthlyEarnings[index - 1] : { percentage: 0 }

            const newPercentage = Number(stat.percentage) + (Number(receiverPercentageChange) - 100)

            const updatedPercentage = comparePercentage(newPercentage, previousMonthData.percentage)

            return {
                ...plainStat,
                percentage: newPercentage,
                earned: Number(plainStat.earned) + Number(amount),
                percentageChange: updatedPercentage
            }
        }
        return plainStat
    })

    if (!foundMatchEarned) {
        updatedMonthlyEarned.push({
            year: currentYear,
            month: currentMonth,
            earned: amount,
            percentage: Number(receiverPercentageChange) - 100,
            percentageChange: comparePercentage(Number(receiverPercentageChange) - 100, receiverWallet.monthlyEarnings[receiverWallet.monthlyEarnings.length - 2].percentage)
        })
    }

    await Wallet.updateOne({ '_id': receiverId }, {
        $set: {
            balance: {
                initialBalance: receiverWallet.balance.currentBalance,
                currentBalance: receiverWallet.balance.currentBalance + amount,
                percentageChange: receiverPercentageChange - 100
            },
            totalEarned: receiverWallet.totalEarned + amount,
            monthlyStats: monthlyStats,
            monthlyEarnings: updatedMonthlyEarned
        },
        $pull: {
            pending_owned_rides_transactions: {
                rideId: id ? id : ""
            }
        },
        $push: {
            transactions: {
                _id: uuidv4().slice(-5),
                type: "Received",
                senderId: senderId,
                receiverId: receiverId,
                transactionId: id ? id : uuidv4().slice(-5),
                date: new Date(),
                amount: amount,
                status: 'completed',
                method: method,
                invoiceUrl: "nothing",
                description: id ? "Payment for ride " + id : "Payment for transfer"
            }
        }
    })

    await Notification.deleteOne({ _id: notificationId })

    const notification = {
        _id: uuidv4().slice(-5),
        type: "Payment",
        userId: receiverId,
        reference_url: `/dashboard?page=wallet`,
        message: `Payment has been received from user #${senderId.slice(-5)} of PKR ${amount}`,
        createdAt: new Date(),
        updatedAt: new Date(),
        is_read: false,
    }

    await Notification.create(notification)

    const updatedWallet = await Wallet.findOne({ '_id': senderId })

    return {
        updatedMonthlyEarned: updatedMonthlyEarned,
        monthlyStats: monthlyStats,
        notification: notification,
        updatedWallet: updatedWallet
    }
}

async function updateWalletForAddMoney(userId, amount, method, notificationId) {

    const receiverWallet = await Wallet.findOne({ '_id': userId })
    const receiverPercentageChange = ((receiverWallet.balance.currentBalance + amount) / receiverWallet.balance.currentBalance) * 100

    await Wallet.updateOne({ '_id': userId }, {
        $set: {
            balance: {
                initialBalance: receiverWallet.balance.currentBalance,
                currentBalance: receiverWallet.balance.currentBalance + amount,
                percentageChange: receiverPercentageChange - 100
            }
        },
        $push: {
            transactions: {
                _id: uuidv4().slice(-5),
                type: "Add Money",
                senderId: userId,
                receiverId: userId,
                transactionId: uuidv4().slice(-5),
                date: new Date(),
                amount: amount,
                status: 'completed',
                method: method,
                invoiceUrl: "nothing",
                description: "Add Money"
            }
        }
    })

    await Notification.deleteOne({ _id: notificationId })

    const notification = {
        _id: uuidv4().slice(-5),
        type: "Add Money",
        userId: userId,
        reference_url: `/dashboard?page=wallet`,
        message: `PKR ${amount} has been added to your wallet excluding fees.`,
        createdAt: new Date(),
        updatedAt: new Date(),
        is_read: false,
    }

    await Notification.create(notification)

    return {
        updatedMonthlyEarned: updatedMonthlyEarned,
        monthlyStats: monthlyStats,
        notification: notification
    }
}

//for adding months in stats if new month starts
walletRouter.get('/add-monthly-updates', async (req, res) => {
    const cookie = req.cookies?.token;

    if (!cookie) {
        return res.status(404).send({ message: "User not verified. Please sign in.", statusCode: 404 });
    }


    try {

        const secret = new TextEncoder().encode(process.env.SECRET_KEY)
        const { payload } = await jwtVerify(cookie, secret)

        const userId = payload._id

        const wallet = await Wallet.findOne({ '_id': userId })

        if (!wallet) return res.status(404).send({ message: "Wallet not found", statusCode: 404 })

        //checking and adding monthlyStats
        const currentMonth = new Date().toLocaleString('default', { month: 'long' })
        const currentYear = new Date().getFullYear()

        const existingMonth = wallet.monthlyStats.find(stat => stat.month === currentMonth && stat.year === currentYear)
        const existingMonthlyEarnings = wallet.monthlyEarnings.find(stat => stat.month === currentMonth && stat.year === currentYear)
        const existingMonthlySpent = wallet.monthlySpent.find(stat => stat.month === currentMonth && stat.year === currentYear)

        let monthlyStats = wallet.monthlyStats
        let monthlyEarnings = wallet.monthlyEarnings
        let monthlySpent = wallet.monthlySpent

        if (!existingMonth) {
            monthlyStats.push({
                month: currentMonth,
                year: currentYear,
                spent: 0,
                earned: 0,
                percentage: 0,
                percentageChange: 0
            })
        }

        if (!existingMonthlyEarnings) {
            monthlyEarnings.push({
                month: currentMonth,
                year: currentYear,
                earned: 0,
                percentage: 0,
                percentageChange: 0
            })
        }

        if (!existingMonthlySpent) {
            monthlySpent.push({
                month: currentMonth,
                year: currentYear,
                spent: 0,
                percentage: 0,
                percentageChange: 0
            })
        }

        await Wallet.updateOne({ '_id': userId }, {
            $set: {
                monthlyStats: monthlyStats,
                monthlyEarnings: monthlyEarnings,
                monthlySpent: monthlySpent
            }
        })

        return res.status(200).send({ message: "Monthly stats added successfully", statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Internal Server Error" + err, statusCode: 500, error: err })
    }
})

walletRouter.post('/pay', async (req, res) => {

    const { senderId, receiverId, amount, type, spendingCategory, initialAmount, method, notificationId, id } = req.body

    try {

        const data = await updateWallet(senderId, receiverId, amount, type, spendingCategory, initialAmount, id, method, notificationId)

        return res.status(200).send({ message: "Your payment has been sent successfully.", updatedMonthlyStats: data.updatedMonthlyEarned, monthlyStats: data.monthlyStats, notification: data.notification, updatedWallet: data.updatedWallet, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in paying, " + err, statusCode: 500, error: err })
    }
})

walletRouter.get('/check-payment', async (req, res) => {
    const { tracker, userId, receiverId, type, spendingCategory, initialAmount, method, notificationId } = req.query

    if (!tracker) return res.status(404).send({ message: "Traker id is required.", statusCode: 404 })

    try {

        const payment = await Payment.findOne({ '_id': tracker })

        let data = {}

        if (payment.status === 'PAID' && payment.user.endsWith("@gmail.com") && type != 'addmoney') {
            data = await updateWallet(userId, receiverId, payment.received, type, spendingCategory != "" ? spendingCategory : 'transfer', initialAmount != "" ? initialAmount : payment.received, uuidv4(), method != "" ? method : 'card', notificationId != "" ? notificationId : uuidv4())
        }
        else if (payment.status === 'PAID' && type == 'addmoney') {
            data = await updateWalletForAddMoney(userId, payment.received, method != "" ? method : 'card', notificationId != "" ? notificationId : uuidv4())
        }

        await Payment.updateOne({ '_id': tracker }, { $set: { 'user': userId } })

        return res.status(200).send({ message: "Payment successfull.", data: payment, updatedMonthlyStats: data.updatedMonthlyEarned, monthlyStats: data.monthlyStats, notification: data.notification, statusCode: 200 })
    } catch (err) {
        return res.status(200).send({ message: "Error fetching payment data, " + err, statusCode: 200 })
    }
})

export default walletRouter