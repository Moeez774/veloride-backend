import mongoose from "mongoose";

const Wallets = new mongoose.Schema({
    _id: { type: String, required: true },
    balance: {
        initialBalance: { type: Number, default: 0 },
        currentBalance: { type: Number, default: 1000 },
        percentageChange: { type: Number, default: 0 }
    },
    pendingTransactions: [
        {
            _id: { type: String, required: true },
            rideId: { type: String, required: true },
            driverId: { type: String, required: true },
            driverName: { type: String, required: true },
            amount: { type: Number, required: true },
            currency: { type: String, required: true },
            type: { type: String, required: true },
            status: { type: String, required: true },
            createdAt: { type: Date, required: true },
            updatedAt: { type: Date, required: true },
        }
    ],
    pending_owned_rides_transactions: [
        {
            _id: { type: String, required: true },
            rideId: { type: String, required: true },
            passengerId: { type: String, required: true },
            passengerName: { type: String, required: true },
            amount: { type: Number, required: true },
            currency: { type: String, required: true },
            type: { type: String, required: true },
            status: { type: String, required: true },
            createdAt: { type: Date, required: true },
            updatedAt: { type: Date, required: true },
        }
    ],
    totalSpent: { type: Number, default: 0 },
    totalEarned: { type: Number, default: 0 },
    monthlySpent: [
        {
            year: Number,
            month: String,
            spent: Number,
            percentage: Number,
            percentageChange: Number
        }
    ],
    monthlyEarnings: [
        {
            year: Number,
            month: String,
            earned: Number,
            percentage: Number,
            percentageChange: Number
        }
    ],
    monthlyStats: [
        {
            year: Number,
            month: String,
            earned: Number,
            spent: Number,
            percentage: Number,
            percentageChange: Number
        }
    ],
    transactions: [
        {
            _id: { type: String },
            type: { type: String },
            transactionId: String,
            date: Date,
            senderId: String,
            receiverId: String,
            amount: Number,
            status: String,
            method: String,
            invoiceUrl: String,
            description: String
        }
    ],
    linkedMethods: [
        {
            _id: { type: String },
            type: { type: String },
            holderName: String,
            name: String,
            accountNumber: String,
            branchCode: String,
            cnic: String,
            logoUrl: String,
            addedAt: Date,
            useForPayments: { type: Boolean, default: false },
            useForPayouts: { type: Boolean, default: false },
            useForBoth: { type: Boolean, default: false },
            status: String
        }
    ],
    spendings: {
        rides: { type: Number, default: 0 },
        transfers: { type: Number, default: 0 },
        tips: { type: Number, default: 0 },
        refunds: { type: Number, default: 0 },
        withdrawals: { type: Number, default: 0 },
        other: { type: Number, default: 0 }
    },
    defaultMethod: String,
    payoutSettings: {
        threshold: Number,
        autoPayout: Boolean,
        accountDetails: {
            type: String,
            accountNumber: String,
            bankName: String,
            ifscCode: String
        }
    },
    refundTracker: {
        totalRequested: { type: Number, default: 0 },
        processed: { type: Number, default: 0 },
        pending: { type: Number, default: 0 }
    },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
})


export const Wallet = mongoose.models?.Wallet ? mongoose.deleteModel('Wallet') || mongoose.model("Wallet", Wallets) : mongoose.model("Wallet", Wallets);
