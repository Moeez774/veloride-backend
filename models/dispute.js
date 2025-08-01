import mongoose from 'mongoose'

const disputeSchema = new mongoose.Schema({
    _id: { type: String, required: true },
    report_against_id: { type: String, required: true },
    report_by_id: { type: String, required: true },
    ride_id: { type: String, required: true },
    issue_type: { type: String, required: true },
    description: { type: String },
    file: { type: String },
    status: { type: String, required: true },
    from: { type: String, required: true },
    against: { type: String, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
})

const Dispute = mongoose.models.Dispute || mongoose.model("Dispute", disputeSchema)

export default Dispute