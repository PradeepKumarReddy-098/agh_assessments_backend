const mongoose = require("mongoose");
const User = new mongoose.Schema({
    aghId: {
        type: String,
    }, //checking the master branch
    firstName: {
        type: String,
        required: true,
        trim: true,
    },
    lastName: {
        type: String,
        trim: true,
    },
    collegeName: {
        type: String,
        required: true,
        trim: true,
    },
    collegeRollNumber: {
        type: String,
        trim: true,
    },
    ugOrPg: {
        type: String,
        required: true,
        trim: true,
    },
    year: {
        type: String,
        required: true,
        trim: true,
    },
    department: {
        type: String,
        required: true,
        trim: true,
    },
    email: {
        type: String,
        required: true,
        trim: true,
        unique: true,
        index: true,
        lowercase: true,
    },
    mobileNumber: {
        type: Number,
    },
    countryCode: {
        type: String,
        require: true,
    },
    password: {
        type: String,
        required: true,
        trim: true,
    },
    token: {
        type: String,
    },
    resetPasswordExpires: {
        type: Date,
    },
    accountType: {
        type: String,
        default: "User",
    },
    active: {
        type: Boolean,
        default: false,
    },
    deactivation: {
        type: Boolean,
        default: false,
    },
    deactivationDoneby: {
        type: String,
    },
    image: {
        type: String,
    },
    rank: {
        type: Number,
        trim: true,
    },
    coursesProvidedByCollege: {
        type: String,
        trim: true,
    },
    elearningProvidedByCollege: {
        type: String,
        trim: true,
    },
    testProvidedByCollege: {
        type: String,
        trim: true,
    },
    companySpecificTest: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanySpecific",
        },
    ],
    companySpecificTestStatus: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanySpecificUser",
        },
    ],
    numberOfCoursesBought: [
        {
            type: String,
            trim: true,
        },
    ],
    listOfAptitudeTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfLogicalReasoning: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfVerbalReasoning: [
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
    completedAptitudeTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsMark",
        },
    ],
    // completedLsrwTests: [
    //   {
    //     type: mongoose.Schema.Types.ObjectId,
    //     ref: "AptitudeTestsMark",
    //   },
    // ],
    aptitudeTestAverage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "AptitudeTestAverage",
    },
    completedLogicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsMark",
        },
    ],
    completedVerbalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsMark",
        },
    ],
    completedTechnicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsMark",
        },
    ],
    completedlsrwTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsMark",
        },
    ],
    technicalTestAverage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "TechnicalTestAverage",
    },
    lsrwTestAverage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "LsrwTestsAverage",
    },
    completedElearningAptitudeTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsElearningMark",
        },
    ],
    elearningaptitudeTestAverage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ElearningAptitudeTestAverage",
    },
    completedElearningVerbalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsElearningMark",
        },
    ],
    completedElearningLogicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsElearningMark",
        },
    ],
    completedElearningTechnicalTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsElearningMark",
        },
    ],
    elearningtechnicalTestAverage: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "ElearningTechnicalTestAverage",
    },
    completedAptitudeTestsAdmin: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestScheduledCompleted",
        },
    ],
    completedTechnicalTestsAdmin: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AdminTechnicalTestScheduledCompleted",
        },
    ],
    completedMockInterviewTests: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "ai_usage",
        },
    ],
    listOfElearningAptitude: [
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
    listOfElearningLogical: [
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
    listOfAptitudeTestsByAdmin: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTestsScheduledToStudents",
        },
    ],
    listOfScheduledTechnicalTestsByAdmin: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AdminTechnicalTestScheduledToStudent",
        },
    ],
    testAttempted: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "dailyProgress",
        },
    ],
    testRemaining: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "TestRemaining",
    },
    aiMockInterviewRemaining: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "TestRemaining",
    },
    recentlySubmittedTest: {
        type: String,
    },
    validityInDays: {
        type: Number,
    },
    validity: {
        type: Date,
    },
    loginTime: {
        type: Date,
    },
    lastTesttakenTime: {
        type: Date,
    },
    streakStartDate: {
        type: Date,
    },
    dailyStreak: {
        type: Number,
    },
    maximumStreak: {
        type: Number,
    },
    collegeBatch: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "BatchesUser",
    },
    mockInterviewScheduledToStudents: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MockInterviewScheduledToStudents",
        },
    ],
    batchesEarned: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Batches",
        },
    ],
    totalCodingMarks: {
        type: Number,
        default: 0,
    },
    isPremium: {
        type: Boolean,
        default: false,
    },
    sessionId: {
        type: String,
    },
});
User.index({ collegeName: 1, department: 1, ugOrPg: 1, year: 1 });
module.exports = mongoose.model("User", User);
