const mongoose = require("mongoose");
const JuniorCollegeAdminSchema = new mongoose.Schema(
    {
        email: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
        },
        parentAdmin: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            ref: "Admin",
        },
        collegeName: {
            type: String,
            required: true,
        },
        firstName: {
            type: String,
            required: true,
            trim: true,
        },
        lastName: {
            type: String,
            trim: true,
        },
        accountType: {
            type: String,
            default: "JuniorCollegeAdmin",
            require: true,
        },
        password: {
            type: String,
            require: true,
            trim: true,
        },
        active: {
            type: Boolean,
            default: true,
            require: true,
        },
        authorizedDepartments: [String],
    },
    {
        timestamps: true,
    },
);
module.exports = mongoose.model(
    "Junior_College_Admin",
    JuniorCollegeAdminSchema,
);
