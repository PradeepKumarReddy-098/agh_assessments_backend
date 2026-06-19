const mongoose = require("mongoose");
const BatchesUser = require("../models/College-Batches");

exports.getBatchesDropdownCollegeadmin = async (req, res) => {
  try {
    const { adminId } = req.query;

    if (!adminId || !mongoose.Types.ObjectId.isValid(adminId)) {
      return res.status(400).json({
        success: false,
        message: "Valid adminId is required",
      });
    }

    const allBatches = await BatchesUser.aggregate([
      { $match: { collegeDetails: new mongoose.Types.ObjectId(adminId) } },
      {
        $project: {
          _id: 1,
          batchName: 1,
          numberOfStudents: { $size: { $ifNull: ["$UserDetails", []] } },
        },
      },
      { $sort: { batchName: 1 } },
    ]);

    const batches = allBatches.map((batch) => ({
      id: batch._id,
      name: batch.batchName,
      numberOfStudents: batch.numberOfStudents,
    }));

    return res.status(200).json({
      success: true,
      data: batches,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Something went wrong while fetching batches. Please try again later.",
      error: err?.message,
    });
  }
};
