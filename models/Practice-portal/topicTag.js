const mongoose = require("mongoose");

const topicTagSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
        },
        totalQuestions: {
            type: Number,
        },
        type: {
            type: String,
            required: true,
            enum: ["MCQ", "CODING", "SQL"],
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("topic_tag", topicTagSchema);
