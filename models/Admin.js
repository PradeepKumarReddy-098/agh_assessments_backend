const mongoose = require("mongoose");
const AdminSchema = new mongoose.Schema({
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
  collegeName: {
    type: String,
    required: true,
    trim: true,
    index: true,
  },
  email: {
    type: String,
    required: true,
    trim: true,
    lowercase: true,
    unique: true
  },
  mobileNumber: {
    type: Number,
    required: true,
  },
  countryCode: {
    type: String,
    required: true,
  },
  password: {
    type: String,
    required: true,
    trim: true,
  },
  courseAccess: [
    { type: mongoose.Schema.Types.ObjectId, ref: "CourseProvider" },
  ],
  token: {
    type: String,
  },
  resetPasswordExpires: {
    type: Date,
  },
  accountType: {
    type: String,
    default: "Admin",
  },
  active: {
    type: Boolean,
    default: false,
  },
  image: {
    type: String,
  },
  totalTabSwitches: {
    type: Number,
    default: 1000,
  },
  languages: [
    {
      type: String,
    },
  ],
  listOfStudentsRequests: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  ],
  listOfStudents: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
  ],
  listOfAptitudeTestsByAdmin: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AptitudeTestsScheduled",
    },
  ],
  listOfTechnicalTestsByAdmin: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminTechnicalTest",
    },
  ],
  adminLabTests: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "admin_lab_test",
    },
  ],
  adminAssignments: [
    //we need to change it
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminAssignments",
    },
  ],
  scheduledAptitudeTestsByAdmin: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AptitudeTestsScheduledToStudents",
    },
  ],
  scheduledTechnicalTestsByAdmin: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminTechnicalTestScheduledToStudent",
    },
  ],
  scheduledMockInterviewTestsByAdmin: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MockInterviewScheduledToStudents",
    },
  ],
  deactivateStudents: {
    type: Boolean,
    default: false,
  },
  validity: {
    type: Date,
  },
  numberOfStudents: {
    type: Number,
  },
});
module.exports = mongoose.model("Admin", AdminSchema);
