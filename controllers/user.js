const User = require("../models/User");

exports.getStudents = async (req, res) => {
  try {
    const normalizeArrayQueryParam = (...values) => {
      for (const value of values) {
        if (Array.isArray(value)) {
          return value.filter(Boolean);
        }

        if (typeof value === "string" && value.trim()) {
          return [value];
        }
      }

      return [];
    };

    const {
      page = 1,
      limit = 20,
      search = "",
      year = "",
      ugOrPg = "",
      collegeName = "",
      selectAll = false,
    } = req.query;

    const departments = normalizeArrayQueryParam(
      req.query.departments,
      req.query["departments[]"],
    );
    const batches = normalizeArrayQueryParam(
      req.query.batches,
      req.query["batches[]"],
    );
    const colleges = normalizeArrayQueryParam(
      req.query.colleges,
      req.query["colleges[]"],
    );

    const query = {};

    if (colleges.length > 0) {
      query.collegeName = {
        $in: colleges.map((selectedCollege) => selectedCollege.trim()),
      };
    } else if (collegeName) {
      query.collegeName = collegeName;
    }

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { collegeRollNumber: { $regex: search, $options: "i" } },
      ];
    }

    if (departments.length > 0) {
      query.department = { $in: departments };
    }

    if (batches.length > 0) {
      query.collegeBatch = { $in: batches };
    }

    if (year) query.year = year;
    if (ugOrPg) query.ugOrPg = ugOrPg;

    if (selectAll === "true") {
      const students = await User.find(query)
        .select("firstName lastName email collegeName collegeRollNumber department year ugOrPg")
        .sort({ firstName: 1 })
        .lean();

      return res.status(200).json({
        success: true,
        students,
        pagination: {
          total: students.length,
          page: 1,
          limit: students.length,
          hasNextPage: false,
          nextPage: null,
        },
      });
    }

    const pageNumber = Number(page);
    const limitNumber = Number(limit);
    const skip = (pageNumber - 1) * limitNumber;

    const students = await User.find(query)
      .select("firstName lastName email collegeName collegeRollNumber department year ugOrPg")
      .sort({ firstName: 1 })
      .skip(skip)
      .limit(limitNumber)
      .lean();

    const total = await User.countDocuments(query);

    return res.status(200).json({
      success: true,
      students,
      pagination: {
        total,
        page: pageNumber,
        limit: limitNumber,
        hasNextPage: skip + students.length < total,
        nextPage: skip + students.length < total ? pageNumber + 1 : null,
      },
    });
  } catch (error) {
    console.error("Get Students Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch students",
    });
  }
};
