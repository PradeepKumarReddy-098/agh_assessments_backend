const mongoose = require("mongoose");
const TestcaseSchema = new mongoose.Schema(
    {
        seed: { type: String }, // Seed data for this testcase
        expectedOutput: { type: Array }, // Correct output for this seed
        sqlProblem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SQLQuestion",
            // required: true,
        },
        visibleToUser: {
            type: Boolean,
            default: false,
            // required: true,
        },
    },
    { timestamps: true }
);

const SQLQuestionSchema = new mongoose.Schema(
    {
        title: { type: String, required: true },
        description: { type: String, required: true },
        schema: { type: String, required: true },
        queryTemplate: { type: String },
        testcases: { type: [TestcaseSchema], default: [] },
        difficulty: {
            type: String,
            enum: ["Easy", "Medium", "Hard"],
            default: "Easy",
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
        // companyTags: [
        //   // Remove the outer object wrapper
        //   {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: "company_tag",
        //   },
        // ],
        // topicTags: [
        //   // Remove the outer object wrapper
        //   {
        //     type: mongoose.Schema.Types.ObjectId,
        //     ref: "topic_tag",
        //   },
        // ],
        createdAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
);

const SQLQuestion = mongoose.model("SQLQuestion", SQLQuestionSchema);
const Testcase = mongoose.model("Testcase", TestcaseSchema);

module.exports = { SQLQuestion, Testcase };
