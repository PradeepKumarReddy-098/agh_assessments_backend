const mongoose = require("mongoose");
const codeSchema = new mongoose.Schema(
    {
        language: {
            type: String,
            required: true,
        },
        languageId: {
            type: Number,
            required: true,
        },
        // user code
        code: {
            type: String,
            required: true,
        },
        solutionCode: {
            type: String,
            required: true,
        },
        timeLimit: {
            //seconds
            type: Number,
            required: true,
        },
        memoryLimit: {
            //kb
            type: Number,
            required: true,
        },
        codingProblem: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "coding_problem",
            required: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("code", codeSchema);
