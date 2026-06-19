const mongoose = require("mongoose");

const DeletedAGHAssessmentSchema = new mongoose.Schema(
    {
        assessmentId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            index: true,
        },
        admin: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
            required: true,
            index: true,
        },
        assessment: {
            type: mongoose.Schema.Types.Mixed,
            required: true,
        },
        results: {
            type: [mongoose.Schema.Types.Mixed],
            default: [],
        },
        deletedAt: {
            type: Date,
            default: Date.now,
        },
        expiresAt: {
            type: Date,
            required: true,
            index: { expires: 0 },
        },
    },
    { timestamps: true },
);

DeletedAGHAssessmentSchema.index(
    { assessmentId: 1, admin: 1 },
    { unique: true },
);

module.exports = mongoose.model(
    "deleted_agh_assessment",
    DeletedAGHAssessmentSchema,
);
