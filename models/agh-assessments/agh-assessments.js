const mongoose = require("mongoose");

const getOnTestSchema = {
    easy: {
        type: Number,
        default: 0,
    },
    medium: {
        type: Number,
        default: 0,
    },
    hard: {
        type: Number,
        default: 0,
    },
};

// it will hold scheduled agh assessments.
const AGHAssessmentSchema = new mongoose.Schema(
    {
        assessmentType: {
            type: String,
            enum: ["Main Assessment", "Company Specific Assessment"],
            default: "Main Assessment",
        },
        name: {
            type: String,
            required: true,
            index: true,
            trim: true,
        },
        timerRunType: {
            enum: ["Assessment", "Section"],
            type: String,
            required: true,
            default: "Assessment",
        },
        duration: {
            type: Number,
        },
        admin: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
        createdBy: {
            type: String,
            enum: ["superadmin", "admin"],
            default: "admin",
            index: true,
        },
        sections: [
            {
                name: {
                    type: String,
                    required: true,
                    index: true,
                    trim: true,
                },
                sectionDuration: {
                    type: Number,
                },
                codingProblemsMarkConfig: getOnTestSchema,
                codingProblems: [
                    {
                        type: mongoose.Schema.Types.ObjectId,
                        ref: "coding_problem",
                    },
                ],
                codingProblemsGetOnTest: getOnTestSchema,
                sqlProblems: [
                    {
                        type: mongoose.Schema.Types.ObjectId,
                        ref: "SQLQuestion",
                    },
                ],
                sqlProblemsMarkConfig: getOnTestSchema,
                sqlProblemsGetOnTest: getOnTestSchema,
                mcqProblems: [
                    {
                        type: mongoose.Schema.Types.ObjectId,
                        ref: "Questions",
                    },
                ],
                mcqProblemsGetOnTest: getOnTestSchema,
                mcqProblemsMarkConfig: getOnTestSchema,
            },
        ],
        // can start after it.
        startDateTime: {
            type: Date,
            required: true,
            index: true,
        },
        // can't start after it
        endDateTime: {
            type: Date,
            required: true,
        },
        scheduledForUsers: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        usersWhoNotCompleted: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        usersWhoAttempting: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        usersWhoCompleted: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        usersWhoGotReattempt: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
        maxViolationsAllowed: {
            type: Number,
            default: 50,
        },
        isResultPublished: {
            type: Boolean,
            default: false,
        },
        groupId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "grouped_agh_assessment",
        },
    },
    { timestamps: true },
);

//TODO: need to implement below features.
// assessment can't be edit after start time passed.
// assessment can be cancel before end time.

const AGHAssessment = mongoose.model("agh_assessment", AGHAssessmentSchema);

module.exports = AGHAssessment;
