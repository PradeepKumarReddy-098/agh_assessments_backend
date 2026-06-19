const mongoose = require("mongoose");
const CourseProviderSchema = new mongoose.Schema(
  {
    year: {
      type: String,
      index: true,
      required: true,
    },
    ugorpg: {
      type: String,
      enum: ["UG", "PG"],
      required: true,
      index: true,
    },
    practiceTest: {
      type: String,
      required: true,
    },
    elearningTest: {
      type: String,
      required: true,
    },
    validityTill: {
      type: Date,
      required: true,
    },
    duration: {
      type: Number,
      required: true,
    },
    departments: [
      {
        type: String,
        required: true,
      },
    ],
    aptitudeTestsBehaviour: {
      type: String,
      required: true,
      enum: ["LOCKED", "UNLOCKED"],
      default: "LOCKED",
    },
    aptitudeELearningTestsBehaviour: {
      type: String,
      required: true,
      enum: ["LOCKED", "UNLOCKED"],
      default: "LOCKED",
    },
    technicalTestsBehaviour: {
      type: String,
      required: true,
      enum: ["LOCKED", "UNLOCKED"],
      default: "LOCKED",
    },
    technicalELearningTestsBehaviour: {
      type: String,
      required: true,
      enum: ["LOCKED", "UNLOCKED"],
      default: "LOCKED",
    },
    admin: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },
  },
  { timestamps: true }
);

CourseProviderSchema.index({ year: 1, ugorpg: 1 });
module.exports = mongoose.model("CourseProvider", CourseProviderSchema);
