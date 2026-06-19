const mongoose = require("mongoose");

// mcqProblemSchema (local)
const McqProblemObjectForResult = {
    question: {
        type: String,
        required: true,
        trim: true,
    },
    questionImage: {
        type: String,
    },
    optionA: {
        type: String,
        trim: true,
    },
    optionAImage: {
        type: String,
    },
    optionB: {
        type: String,
        trim: true,
    },
    optionBImage: {
        type: String,
    },
    optionC: {
        type: String,
        trim: true,
    },
    optionCImage: {
        type: String,
    },
    optionD: {
        type: String,
        trim: true,
    },
    optionDImage: {
        type: String,
    },
    optionE: {
        type: String,
        trim: true,
    },
    optionEImage: {
        type: String,
    },
    questionLevel: {
        type: String,
        trim: true,
    },
    userAnswer: {
        type: String,
        trim: true,
        enum: ["a", "b", "c", "d", "e", ""],
        // can only be a, b, c, d, or e  , "" is neccessary
    },
    correctAnswer: {
        type: String,
        trim: true,
        enum: ["a", "b", "c", "d", "e", ""],
        // can only be a, b, c, d, or e , "" is neccessary
    },
    containMark: {
        type: Number,
        required: true,
    },
    obtainedMark: {
        type: Number,
        required: true,
        default: 0,
    },
};

const CodingProblemObjectForResult = {
    title: {
        type: String,
        required: true,
    },
    description: {
        type: String,
        required: true,
        // it is in mark down
    },
    questionLevel: {
        type: String,
        required: true,
    },
    inputRules: {
        type: String,
    },
    basicCodeCpp: {
        type: String,
        required: true,
    },
    basicCodeC: {
        type: String,
        required: true,
    },
    basicCodeJava: {
        type: String,
        required: true,
    },
    basicCodePython: {
        type: String,
        required: true,
    },
    testcase: {
        input: {
            type: String,
            required: true,
        },
        output: {
            type: String,
            required: true,
        },
    },
    selectedLanguage: {
        type: String,
        required: true,
    },
    submitted: {
        type: Boolean,
        required: true,
        default: false,
    },
    containMark: {
        type: Number,
        required: true,
    },
    obtainedMark: {
        type: Number,
        required: true,
        default: 0,
    },

    submissionResult: {
        type: mongoose.SchemaTypes.Mixed,
    },
    compilationResult: {
        type: mongoose.SchemaTypes.Mixed,
    },
};

const QuestionResultSchema = new mongoose.Schema({
    questionType: {
        type: String,
        enum: ["mcq", "coding"],
        required: true,
    },

    mcqProblem: {
        type: McqProblemObjectForResult,
        required: function () {
            return this.type === "mcq";
        },
    },

    codingProblem: {
        type: CodingProblemObjectForResult,
        required: function () {
            return this.type === "coding";
        },
    },
});

const SectionResultSchema = new mongoose.Schema({
    sectionName: {
        type: String,
        required: true,
    },

    totalMarks: {
        type: Number,
        required: true,
    },

    obtainedMarks: {
        type: Number,
        required: true,
    },

    questions: [QuestionResultSchema],
});

const AGHAssessmentResultSchema = new mongoose.Schema(
    {
        scheduledAghAssessment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "agh_assessment",
            required: true,
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },

        username: {
            type: String,
            required: true,
        },

        collegeRollNumber: {
            type: String,
            default: "N/A",
        },

        startedAt: {
            type: Date,
            required: true,
        },

        completedAt: {
            type: Date,
            default: Date.now,
        },

        totalMarks: {
            type: Number,
            required: true,
        },

        obtainedMarks: {
            type: Number,
            required: true,
        },
        timeTakenInMs: {
            type: Number,
            required: true,
        },

        percentage: Number,

        correct: Number,
        wrong: Number,
        unattempted: Number,

        violationsDone: {
            type: Number,
            default: 0,
        },

        submissionReason: {
            type: String,
        },

        sections: [SectionResultSchema],
    },
    { timestamps: true },
);

AGHAssessmentResultSchema.index({
    scheduledAghAssessment: 1,
    obtainedMarks: -1,
    timeTakenInMs: 1,
});

AGHAssessmentResultSchema.index({
    scheduledAghAssessment: 1,
    user: 1,
});

module.exports = mongoose.model(
    "agh_assessment_result",
    AGHAssessmentResultSchema,
);
