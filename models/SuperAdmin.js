const mongoose = require("mongoose");
const SuperAdmin = new mongoose.Schema({
    firstName: {
        type: String,
        required: true,
        trim: true,
    },
    lastName: {
        type: String,
        required: true,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        unique: true
    },
    password: {
        type: String,
        required: true,
    },
    active: {
        type: Boolean,
        default: true,
    },
    token: {
        type: String,
    },
    resetPasswordExpires: {
        type: Date,
    },
    mobileNumber: {
        type: Number,
        required: true,
    },
    countryCode: {
        type: String,
        require: true,
    },
    accountType: {
        type: String,
        default: "SuperAdmin",
    },
    waitingListStudents: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    listOfElearningAptitude: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfElearningLogical: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfElearningVerbal: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfElearningTechnical: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalElearning",
        },
    ],
    listOfCollegeRequests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
    ],
    listOfColleges: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Admin",
        },
    ],
    listOfStudents: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    rejectedUsers: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        },
    ],
    listOfCollegeCourses: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CollegeCourses",
        },
    ],
    listOfStudentsCourses: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentsCourses",
        },
    ],
    listOfSuperAdminJuniorRequests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SuperAdminJunior",
        },
    ],

    listOfSuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SuperAdminJunior",
        },
    ],
    listOfSuperAdminJuniorRejected: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "SuperAdminJunior",
        },
    ],
    listOfAptitudeTestsRequestsBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfTechnicalTestsRequestsBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalTests",
        },
    ],
    listOfCompanySpecificAptitudeTestBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanySpecificAptitude",
        },
    ],
    listOfCompanySpecificTechnicalTestBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanySpecificTechnical",
        },
    ],
    listOfElearningAptitudeRequestsBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ElearningAptitude",
        },
    ],
    listOfAptitudeTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfVerbalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfLogicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfTechnicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalTests",
        },
    ],
    listOfCompanySpecificAptitudeTestBySuperAdminJunior: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanySpecific",
        },
    ],
});
module.exports = mongoose.model("SuperAdmin", SuperAdmin);
