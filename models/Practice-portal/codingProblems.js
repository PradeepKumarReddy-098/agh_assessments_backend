const mongoose = require("mongoose");
const codingProblemSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: true,
            unique: true,
        },
        description: {
            type: String,
            required: true,
        },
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
        difficulty: {
            type: String,
            enum: ["Easy", "Medium", "Hard"],
            required: true,
        },
        marks: {
            type: Number,
            min: 0,
            required: true,
            default: 0,
        },
        hints: {
            type: [
                {
                    title: { type: String, required: true },
                    text: { type: String, required: true },
                    order: { type: Number, required: true },
                    _id: false,
                },
            ],
            validate: [
                {
                    validator: function (v) {
                        const diff = this.difficulty;

                        if (diff === "Easy") {
                            return v.length === 1;
                        } else if (diff === "Medium") {
                            return v.length >= 1 && v.length <= 2;
                        } else if (diff === "Hard") {
                            return v.length >= 2 && v.length <= 3;
                        }
                        return true;
                    },
                    message: function (props) {
                        const diff = this.difficulty;
                        if (diff === "Easy")
                            return "Easy problems must have exactly 1 hint.";
                        if (diff === "Medium")
                            return "Medium problems require between 1 and 2 hints.";
                        if (diff === "Hard")
                            return "Hard problems require between 2 and 3 hints.";
                        return "Invalid number of hints for this difficulty.";
                    },
                },
            ],
        },
        videoExplanations: [
            {
                title: { type: String, required: true },
                url: { type: String, required: true },
                type: {
                    type: String,
                    enum: [
                        "Solution Walkthrough",
                        "Concept Explanation",
                        "Optimization Technique",
                        "Other",
                    ],
                    default: "Other",
                },
                isPremium: { type: Boolean, default: true },
                _id: false,
            },
        ],
        solutionApproach: {
            type: String,
            default: "",
        },
        status: {
            type: String,
            enum: ["Publish", "Draft"],
            default: "Draft",
            required: true,
        },
        problemSets: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "problem_set",
            },
        ],
        inputRules: {
            type: String,
        },
        isInListOfPOD: {
            type: Boolean,
            required: true,
            default: false,
        },
        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            refPath: "createdByModel",
        },
        createdByModel: {
            type: String,
            required: true,
            enum: ["SuperAdmin", "SuperAdminJunior", "Admin"],
        },
    },
    { timestamps: true },
);

module.exports = mongoose.model("coding_problem", codingProblemSchema);
