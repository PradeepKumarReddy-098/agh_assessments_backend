const mongoose = require("mongoose");

// mcqProblemSchema (local)
const McqProblemObject = {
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
        default: "",
        // can only be a, b, c, d, or e
    },
    containMark: {
        type: Number,
        required: true,
    },
    markedAsPreview: {
        type: Boolean,
        required: true,
        default: false,
    },
};

const CodingProblemObject = {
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
    markedAsPreview: {
        type: Boolean,
        required: true,
        default: false,
    },
    containMark: {
        type: Number,
        required: true,
    },
    submissionResult: {
        type: mongoose.SchemaTypes.Mixed,
    },
    compilationResult: {
        type: mongoose.SchemaTypes.Mixed,
    },
};

// it will hold scheduled agh assessments.
const AGHOnProgressAssessmentSchema = new mongoose.Schema(
    {
        scheduledAghAssessment: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "agh_assessment",
            required: true,
        },
        name: {
            type: String,
            required: true,
            index: true,
        },
        timerRunType: {
            enum: ["Assessment", "Section"],
            type: String,
            required: true,
            default: "Assessment",
        },
        duration: {
            type: Number,
            required: true,
        },
        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
        },
        sections: [
            {
                name: {
                    type: String,
                    required: true,
                    index: true,
                },
                sectionDuration: {
                    type: Number,
                },
                isCompleted: {
                    // NEW — marks section as done
                    type: Boolean,
                    default: false,
                },
                questions: [
                    {
                        type: {
                            type: String,
                            enum: ["mcq", "coding"],
                            required: true,
                        },

                        mcqProblem: {
                            type: McqProblemObject,
                            required: function () {
                                return this.type === "mcq";
                            },
                        },

                        codingProblem: {
                            type: CodingProblemObject,
                            required: function () {
                                return this.type === "coding";
                            },
                        },
                    },
                ],
            },
        ],
        sectionMarks: [
            {
                sectionName: {
                    type: String,
                },
                sectionIndex: {
                    type: Number,
                },
                totalMarks: {
                    type: Number,
                    default: 0,
                },
                obtainedMarks: {
                    type: Number,
                    default: 0,
                },
            },
        ],
        currentlyActiveQuestion: {
            sectionIndex: {
                // index
                type: Number,
                required: true,
                default: 0,
            },
            questionIndex: {
                // index
                type: Number,
                required: true,
                default: 0,
            },
        },
        currentSectionIndex: {
            type: Number,
            default: 0,
        },
        sectionStartedAt: {
            type: Date,
            default: Date.now,
        },
        totalSections: {
            type: Number,
            default: 0,
        },
        completedSections: {
            type: Number,
            default: 0,
        },
        testStartedAt: {
            type: Date,
            required: true,
            default: Date.now,
        },

        maxViolationsAllowed: {
            type: Number,
            default: 50,
        },

        violationsDone: {
            type: Number,
            default: 0,
        },
        processingLockedAt: { type: Date, default: null },
        isAutoSubmitted: { type: Boolean, default: false },
    },
    { timestamps: true },
);
AGHOnProgressAssessmentSchema.index({ scheduledAghAssessment: 1 });
const AGHOnProgressAssessment = mongoose.model(
    "agh_on_progress_assessment",
    AGHOnProgressAssessmentSchema,
);

module.exports = AGHOnProgressAssessment;
