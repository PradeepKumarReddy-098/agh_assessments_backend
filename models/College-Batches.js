const mongoose = require("mongoose");
const BatchesUser = new mongoose.Schema(
    {
        batchName: {
            type: String,
            required: true,
            trim: true,
        },
        collegeDetails: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
        UserDetails: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "User",
            },
        ],
    },
    { timestamps: true }
);
// its schema file name is College-Batches.js
module.exports = mongoose.model("BatchesUser", BatchesUser);

//6922f2394870c2ebfd9dbe75