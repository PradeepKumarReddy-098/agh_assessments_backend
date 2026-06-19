const mongoose = require("mongoose");
const Questions = new mongoose.Schema(
    {
        title: {
            type: String,
            //require: true,
            trim: true,
        },
        description: {
            type: String,
            // require: true,
            trim: true,
        },
        duration: {
            type: Number,
            trim: true,
        },
        task: {
            type: String,
            trim: true,
        },
        keyPoints: [
            {
                type: String,
                trim: true,
            },
        ],
        practiceGoals: [
            {
                type: String,
                trim: true,
            },
        ],
        question: {
            type: String,
            // require: true,
            trim: true,
        },
        correctAnswer: {
            type: String,
            // require: true,
            trim: true,
        },
        audioQuestionAnswer: {
            type: String,
            // require: true,
            trim: true,
        },
        questionImage: {
            type: String,
        },
        optionA: {
            type: String,
            trim: true,
        },
        optionAImage: {
            type: String,
        },
        optionB: {
            type: String,
            trim: true,
        },
        optionBImage: {
            type: String,
        },
        optionC: {
            type: String,
            trim: true,
        },
        optionCImage: {
            type: String,
        },
        optionD: {
            type: String,
            trim: true,
        },
        optionDImage: {
            type: String,
        },
        enteredAnswer: {
            type: String,
        },
        explanation: {
            type: String,
            trim: true,
        },
        questionLevel: {
            type: String,
            trim: true,
        },

        questioncreatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SuperAdminJunior",
        },
        //we cannot keep this commonly for all the users nanba
        questionType: {
            type: String,
        },

        problemSets: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "problem_set",
            },
        ],

        companyTags: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "company_tag",
            },
        ],
        topicTags: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "topic_tag",
            },
        ],
    },
    { timestamps: true }
);
module.exports = mongoose.model("Questions", Questions);

