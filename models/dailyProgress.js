const mongoose = require("mongoose");
const DailyProgress = new mongoose.Schema(
    {
        userDetails: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
        adminDetails: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
        today: {
            type: String,
            required: true,
        },
        aptitudeTestsCompleted: {
            type: Number,
            default: 0,
        },
        technicalTestsCompleted: {
            type: Number,
            default: 0,
        },
        lsrwTestsCompleted: {
            type: Number,
            default: 0,
        },
        companySpecifictestsCompleted: {
            type: Number,
            default: 0,
        },
        adminAptitudeTestsCompleted: {
            type: Number,
            default: 0,
        },
        adminTechnicalTestsCompleted: {
            type: Number,
            default: 0,
        },
        aghAssessmentsCompleted: {
            type: Number,
            default: 0,
        },
        noOfAttempts: {
            type: Number,
            default: 0,
        },
    },
    { timestamps: true },
);
DailyProgress.index({ today: 1 });
module.exports = mongoose.model("dailyProgress", DailyProgress);
