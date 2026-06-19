const mongoose = require("mongoose");

const codingProblemTestcaseSchema = new mongoose.Schema(
    {
        input: {
            type: String,
            required: true,
        },
        output: {
            type: String,
            required: true,
        },
        codingProblem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "coding_problem",
            required: true,
        },
        visibleToUser: {
            type: Boolean,
            default: false,
            required: true,
        },
    },
    { timestamps: true }
);
codingProblemTestcaseSchema.index({ codingProblem: 1, visibleToUser: 1 });
module.exports = mongoose.model(
    "coding_problem_testcases",
    codingProblemTestcaseSchema
);
