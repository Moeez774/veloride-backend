import { Router } from 'express'
import { Refund } from "../../models/refund.js"

const refundRouter = Router()

refundRouter.post('/all-refund-requests', async (req, res) => {
    const { userId } = req.body

    try {
        const refundRequests = await Refund.find({ 'requested_to': userId })

        return res.status(200).send({ message: "Refund requests fetched successfully.", refundRequests: refundRequests, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching refund requests, " + err, statusCode: 500, error: err })
    }
})


refundRouter.post('/create-refund-request', async (req, res) => {
    const { requested_by, requested_amount, reason, message_from_request_by,transactionId, requested_to, type } = req.body

    if(!requested_amount || !reason) return res.status(400).send({ message: "All fields are required.", statusCode: 400 })

    try {

        const checkRequest = await Refund.findOne({ '_id': transactionId })
        if(checkRequest) return res.status(400).send({ message: "Refund request for this transaction already submitted. Check the refund requests.", statusCode: 400 })

        const refundRequests = await Refund.create({
            _id: transactionId,
            requested_by: requested_by,
            requested_to: requested_to,
            requested_amount: requested_amount,
            reason: reason,
            type: type,
            status: "pending",
            message_from_request_by: message_from_request_by === "" ? "Not provided" : message_from_request_by,
            createdAt: new Date(),
            updatedAt: new Date()
        })

        return res.status(200).send({ message: "Refund request created successfully.", refundRequests: refundRequests, statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in creating refund request, " + err, statusCode: 500, error: err })
    }
})

refundRouter.post('/check-refund-requests', async (req, res) => {
    const { transactionIds } = req.body

    if(!transactionIds) return res.status(400).send({ message: "Transaction IDs are required.", statusCode: 400 })

    try {
        const getRequests = transactionIds.map(async (transactionId) => {
            if(!transactionId) return null
            const refundRequest = await Refund.findOne({ '_id': transactionId })
            return refundRequest ? refundRequest : null
        })

        const allRequests = await Promise.all(getRequests)

        const refundRequests = allRequests.filter(request => request !== null)

        return res.status(200).send({ message: "Refund requests fetched successfully.", refundRequests: refundRequests.length > 0 ? refundRequests : [], statusCode: 200 })

    } catch (err) {
        return res.status(500).send({ message: "Error in fetching refund requests, " + err, statusCode: 500, error: err })
    }
})


export default refundRouter