import { Router } from 'express'
import Dispute from '../models/dispute.js'
import { v4 as uuidv4 } from 'uuid'
const disputeRouter = Router()

disputeRouter.post('/report', async (req, res) => {
    const { rideId, reportAgainstId, reportById, issueType, description, file, from, against } = req.body

    if (!rideId || !reportAgainstId || !reportById || !issueType || !description || !file) return res.status(400).json({ message: 'All fields are required', statusCode: 400 })

    try {

        const isReported = await Dispute.findOne({$and: [{ride_id: rideId}, {report_against_id: reportAgainstId}, {report_by_id: reportById}]})

        if (isReported) return res.status(400).json({ message: 'Issue already reported', statusCode: 400 })

        const dispute = {
            _id: uuidv4(),
            ride_id: rideId,
            report_against_id: reportAgainstId,
            report_by_id: reportById,
            issue_type: issueType,
            status: 'pending',
            from: from,
            against: against,
            description: description,
            file: file,
            updatedAt: new Date(),
            createdAt: new Date()
        }

        await Dispute.create(dispute)

        return res.status(201).json({ message: 'Issue reported successfully', issue: dispute, statusCode: 200 })
    } catch (error) {
        return res.status(500).json({ message: 'Internal server error' + error, statusCode: 500 })
    }
})

export default disputeRouter
