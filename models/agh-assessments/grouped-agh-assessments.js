const mongoose = require("mongoose");

// it will hold scheduled agh assessments.
const GroupedAGHAssessmentSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            index: true,
            trim: true,
        },
        admin: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
        aghAssessments: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "agh_assessment",
            },
        ],
    },
    { timestamps: true },
);

//TODO: need to implement below features.
// assessment can't be edit after start time passed.
// assessment can be cancel before end time.

const GroupedAGHAssessment = mongoose.model(
    "grouped_agh_assessment",
    GroupedAGHAssessmentSchema,
);

module.exports = GroupedAGHAssessment;
