const mongoose = require("mongoose");
const SuperAdminJunior = new mongoose.Schema({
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
        unique: true,
        lowercase: true,
    },
    mobileNumber: {
        type: Number,
        required: true,
        unique: true,
    },
    countryCode: {
        type: String,
        require: true,
        default: "+91",
    },
    password: {
        type: String,
        required: true,
    },
    active: {
        type: Boolean,
        default: false,
    },
    token: {
        type: String,
    },
    resetPasswordExpires: {
        type: Date,
    },
    accountType: {
        type: String,
        default: "SuperAdminJunior",
    },
    listOfAptitudeTestsRequested: [
        //we need to check for everything else in this schemas actually
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfAptitudeTestsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchema",
        },
    ],
    listOfAptitudeQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeQuestionsSuperadminjunior",
        },
    ],
    listOfAptitudeQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaQuestions", //this is the declined aptitude test schema
        },
    ],
    listOfLogicalTestsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfLogicalTestsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchema",
        },
    ],
    listOfLogicalQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeQuestionsSuperadminjunior",
        },
    ],
    listOfLogicalQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaQuestions",
        },
    ],
    listOfVerbalTestsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeTests",
        },
    ],
    listOfVerbalTestsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchema",
        },
    ],
    listOfVerbalQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeQuestionsSuperadminjunior",
        },
    ],
    listOfVerbalQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaQuestions",
        },
    ],
    listOfTechnicalTestsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalTests",
        },
    ],
    listOfTechnicalTestsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCodingTestSchema",
        },
    ],
    listOfTechnicalQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalQuestionsSuperadminjunior",
        },
    ],
    listOfTechnicalQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCodingTestSchemaQuestions",
        },
    ],
    //we should be handling so many thing over here I think so
    listOfTechnicalQuestionsMCQRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalQuestionsMCQSuperadminjunior",
        },
    ],
    listOfTechnicalQuestionsMCQDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCodingTestSchemaMCQQuestions",
        },
    ],
    listOfCompanySpecificAptitudeTestRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanyTestAptitude",
        },
    ],
    listOfCompanySpecificAptitudeTestDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeTestSchema",
        },
    ],
    listOfCompanySpecificLogicalTestRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanyTestAptitude",
        },
    ],
    listOfCompanySpecificLogicalTestDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeTestSchema",
        },
    ],
    listOfCompanySpecificVerbalTestRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanyTestAptitude",
        },
    ],
    listOfCompanySpecificVerbalTestDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeTestSchema",
        },
    ],
    listOfCompanySpecificTechnicalTestRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CompanyTestTechnical",
        },
    ],
    listOfCompanySpecificTechnicalTestDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyTechnicalTestSchema",
        },
    ],
    //FOR COMPANY SPECIFIC AS WELL WE WILL BE HAVING 3 TYPES OF SUBJECTS SUCH AS APTITUDE VERBAL LOGICAL
    listOfCompanySpecificAddAptitudeQuestionRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeCompanyQuestionsSuperadminJunior",
        },
    ],
    listOfCompanySpecificAddAptitudeQuestionDeclined: [
        //this is for declining need to write for it
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeQuestionsSchema",
        },
    ],
    listOfCompanySpecificAddLogicalQuestionRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeCompanyQuestionsSuperadminJunior",
        },
    ],
    listOfCompanySpecificAddLogicalQuestionDeclined: [
        //this is for declining need to write for it
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeQuestionsSchema",
        },
    ],
    listOfCompanySpecificAddVerbalQuestionRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeCompanyQuestionsSuperadminJunior",
        },
    ],
    listOfCompanySpecificAddVerbalQuestionDeclined: [
        //this is for declining need to write for it
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyAptitudeQuestionsSchema",
        },
    ],
    listOfCompanySpecificTechnicalAddMcqQuestionsRequested: [
        //this for adding the company specific mcq question
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalCompanyQuestionsMcqSuperadminJunior",
        },
    ],
    listOfCompanySpecificTechnicalAddMcqQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyTechnicalMCQTestSchema",
        },
    ],
    listOfCompanySpecificTechnicalAddCodingQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalCompanyQuestionsCodingSuperadminJunior",
        },
    ],
    listOfCompanySpecificTechnicalAddCodingQuestionsDeclined: [
        //we need to properly check for that specific questions as well right
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedCompanyTechnicalTestSchema",
        },
    ],
    listOfAptitudeTestElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfAptitudeTestElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestElearningSchema",
        },
    ],
    listOfLogicalTestElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfLogicalTestElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestElearningSchema",
        },
    ],
    listOfVerbalTestElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearning",
        },
    ],
    listOfVerbalTestElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestElearningSchema",
        },
    ],
    listOfAptitudeTestQuestionsElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningQuestionsSuperadminJunior",
        },
    ],
    listOfAptitudeTestQuestionsElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningQuestions",
        },
    ],
    listOfAptitudeTestVideosElearningRequest: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningVideosSuperadminJunior",
        },
    ],
    listOfAptitudeTestVideosElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningVideos",
        },
    ],
    listOfLogicalTestQuestionsElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningQuestionsSuperadminJunior",
        },
    ],
    listOfLogicalTestQuestionsElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningQuestions",
        },
    ],
    listOfLogicalTestVideosElearningRequest: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningVideosSuperadminJunior",
        },
    ],
    listOfLogicalTestVideosElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningVideos",
        },
    ],
    listOfVerbalTestQuestionsElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningQuestionsSuperadminJunior",
        },
    ],
    listOfVerbalTestQuestionsElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningQuestions",
        },
    ],
    listOfVerbalTestVideosElearningRequest: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AptitudeElearningVideosSuperadminJunior",
        },
    ],
    listOfVerbalTestVideosElearningDeclined: [
        //we need to look out for declined videos as well
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedAptitudeTestSchemaElearningVideos",
        },
    ],
    listOfTechnicalTestElearningRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalElearning",
        },
    ],
    listOfTechnicalTestElearningDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedTechnicalTestElearningSchema",
        },
    ],
    listOfTechnicalTestElearningCodingQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalElearningCodingQuestionssuperadminjunior",
        },
    ],
    listOfTechnicalTestElearningCodingQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedTechnicalTestSchemaElearningCodingQuestions",
        },
    ],
    listOfTechnicalTestElearningMcqQuestionsRequested: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalElearningMcqQuestionssuperadminjunior",
        },
    ],
    listOfTechnicalTestElearningMcqQuestionsDeclined: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedTechnicalTestSchemaElearningMcqQuestions",
        },
    ],
    listOfTechnicalTestElearningVideosRequested: [
        //this is for videos added
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "TechnicalElearningVideosSuperadminJunior",
        },
    ],
    listOfTechnicalTestElearningVideosDeclined: [
        //this is for videos declined
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "DeclinedTechnicaltestSchemaElearningVideos",
        },
    ],
});
module.exports = mongoose.model("SuperAdminJunior", SuperAdminJunior);
