const Admin = require("../models/Admin");

exports.getAllColleges = async (req, res) => {
  try {
    const getAllColleges = await Admin.find({})
      .select("collegeName active deactivateStudents")
      .sort({ collegeName: "asc" });
    return res.status(200).json({
      success: true,
      getAllColleges,
      message: "Colleges fetched",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err?.message,
    });
  }
};

exports.getAllDeactivatedColleges = async (req, res) => {
  try {
    const getAllColleges = await Admin.find({ deactivateStudents: true });
    return res.status(200).json({
      success: true,
      getAllColleges,
      message: "Deactivated colleges fetched",
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err?.message,
    });
  }
};