const mongoose = require("mongoose");
const AGHAssessment = require("../models/agh-assessments/agh-assessments");
const AGHAssessmentResult = require("../models/agh-assessments/agh-assessment-results");
const JuniorCollegeAdmin = require("../models/Junior_College_Admin");

const getJuniorAdminAuthorizedDepartments = (source) =>
    Array.isArray(source?.authorizedDepartments)
        ? source.authorizedDepartments.filter(Boolean)
        : [];

const hasJuniorAdminDepartmentRestrictions = (source) =>
    getJuniorAdminAuthorizedDepartments(source).length > 0;

const isSampleDataRequested = (value) => value === true || value === "true";

exports.getAGHAssessmentsList = async (req, res) => {
    try {
        const { page, search, showSampleData, limit = 20 } = req.query;

        if (isSampleDataRequested(showSampleData)) {
            return res.status(200).json({
                success: true,
                data: {
                    results: [
                        {
                            _id: "4545rtde343",
                            name: "Sample Test",
                            departments: ["CSE", "IT"],
                            endDateTime: "2026-03-19T17:40:00.000+00:00",
                            isLive: false,
                            startDateTime: "2026-03-18T17:40:00.000+00:00",
                        },
                    ],
                    hasMore: false,
                },
            });
        }

        const parsedLimit = parseInt(limit, 10);
        const parsedPage = parseInt(page, 10);

        const parsedLimitPlusOne = parsedLimit + 1;

        // Admin path — returns grouped assessments and standalone assessments
        if (req.user.accountType === "Admin") {
            const baseFilter = { admin: new mongoose.Types.ObjectId(req.user.id) };

            const tests = await AGHAssessment.aggregate([
                { $match: baseFilter },
                {
                    $facet: {
                        grouped: [
                            { $match: { groupId: { $ne: null } } },
                            {
                                $lookup: {
                                    from: "grouped_agh_assessments",
                                    localField: "groupId",
                                    foreignField: "_id",
                                    as: "group",
                                },
                            },
                            { $unwind: "$group" },
                            ...(search
                                ? [{ $match: { "group.name": new RegExp(search, "i") } }]
                                : []),
                            {
                                $group: {
                                    _id: "$groupId",
                                    name: { $first: "$group.name" },
                                    startDateTime: { $min: "$startDateTime" },
                                    endDateTime: { $max: "$endDateTime" },
                                },
                            },
                            {
                                $addFields: {
                                    type: "group",
                                    isLive: {
                                        $and: [
                                            { $lte: ["$startDateTime", "$$NOW"] },
                                            { $gte: ["$endDateTime", "$$NOW"] },
                                        ],
                                    },
                                },
                            },
                        ],
                        standalone: [
                            {
                                $match: {
                                    $or: [{ groupId: null }, { groupId: { $exists: false } }],
                                },
                            },
                            ...(search
                                ? [{ $match: { name: new RegExp(search, "i") } }]
                                : []),
                            {
                                $addFields: {
                                    type: "test",
                                    isLive: {
                                        $and: [
                                            { $lte: ["$startDateTime", "$$NOW"] },
                                            { $gte: ["$endDateTime", "$$NOW"] },
                                        ],
                                    },
                                },
                            },
                            {
                                $project: {
                                    _id: 1,
                                    name: 1,
                                    type: 1,
                                    startDateTime: 1,
                                    endDateTime: 1,
                                    isLive: 1,
                                },
                            },
                        ],
                    },
                },
                {
                    $project: { data: { $concatArrays: ["$grouped", "$standalone"] } },
                },
                { $unwind: "$data" },
                { $replaceRoot: { newRoot: "$data" } },
                { $sort: { startDateTime: -1 } },
                { $skip: (parsedPage - 1) * parsedLimit },
                { $limit: parsedLimitPlusOne },
            ]);

            let hasMore = false;
            if (tests.length > parsedLimit) {
                hasMore = true;
                tests.pop();
            }

            return res.status(200).json({
                success: true,
                data: { results: tests, hasMore },
            });
        }

        let filter, user;

        if (req.user.accountType === "JuniorCollegeAdmin") {
            user = await JuniorCollegeAdmin.findById(req.user.id);
            filter = {
                admin: new mongoose.Types.ObjectId(user.parentAdmin),
            };
        } else {
            filter = {
                admin: new mongoose.Types.ObjectId(req.user.id),
            };
        }

        if (search) {
            filter.name = new RegExp(search, "i");
        }

        const pipeline = [
            { $match: filter },

            {
                $lookup: {
                    from: "users",
                    localField: "scheduledForUsers",
                    foreignField: "_id",
                    as: "users",
                },
            },

            { $unwind: "$users" },
        ];

        const allowedDepartments =
            req.user.accountType === "JuniorCollegeAdmin" &&
                hasJuniorAdminDepartmentRestrictions(user)
                ? getJuniorAdminAuthorizedDepartments(user)
                : [];

        if (allowedDepartments.length > 0) {
            pipeline.push({
                $match: {
                    "users.department": { $in: allowedDepartments },
                },
            });
        }

        pipeline.push(
            {
                $project: {
                    name: 1,
                    startDateTime: 1,
                    endDateTime: 1,
                    department: "$users.department",
                },
            },

            {
                $group: {
                    _id: "$_id",
                    name: { $first: "$name" },
                    startDateTime: { $first: "$startDateTime" },
                    endDateTime: { $first: "$endDateTime" },
                    departments: { $addToSet: "$department" },
                },
            },
            {
                $addFields: {
                    isLive: {
                        $and: [
                            { $gte: ["$$NOW", "$startDateTime"] },
                            { $lte: ["$$NOW", "$endDateTime"] },
                        ],
                    },
                },
            },
            { $sort: { startDateTime: -1 } },
            { $skip: (parsedPage - 1) * parsedLimit },
            { $limit: parsedLimitPlusOne },
        );

        //aggregation

        const tests = await AGHAssessment.aggregate(pipeline);

        let hasMore = false;
        if (tests?.length > parsedLimit) {
            hasMore = true;
            tests.pop();
        }

        return res.status(200).json({
            success: true,
            data: {
                results: tests,
                hasMore,
            },
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Server Error",
            error: error.message,
        });
    }
};

exports.aghAssessmentdepartmentWiseSuccessrate = async (req, res) => {
    try {
        const { testId, groupId, showSampleData } = req.query;

        if (isSampleDataRequested(showSampleData)) {
            let data = [
                { _id: "CSE", totalPassed: 300, total: 450 },
                { _id: "IT", totalPassed: 200, total: 350 },
                { _id: "MECH", totalPassed: 334, total: 350 },
                { _id: "BIO", totalPassed: 200, total: 250 },
                { _id: "CIVIL", totalPassed: 100, total: 250 },
                { _id: "AI/ML", totalPassed: 56, total: 350 },
                { _id: "B.TECH", totalPassed: 90, total: 200 },
            ];

            let formattedData = data?.map((value) => {
                let successRatePercentage =
                    value?.total === 0 ? 0 : (value.totalPassed / value.total) * 100;

                let shortName =
                    value?._id?.length > 5 ? `${value?._id?.slice(0, 5)}...` : value?._id;
                return {
                    name: value?._id,
                    shortName: shortName,
                    passedStudents: value?.totalPassed,
                    totalStudents: value?.total,
                    failedStudents: value?.total - value.totalPassed,
                    successRate: `${successRatePercentage.toFixed(2)}%`,
                };
            });

            return res.status(200).json({
                success: true,
                data: formattedData,
            });
        }

        let user;

        let assessmentIdMatch;
        if (groupId) {
            const groupAssessmentIds = await AGHAssessment.distinct("_id", {
                groupId: new mongoose.Types.ObjectId(groupId),
            });
            assessmentIdMatch = { $in: groupAssessmentIds };
        } else {
            assessmentIdMatch = new mongoose.Types.ObjectId(testId);
        }

        let pipeline = [
            {
                $match: {
                    scheduledAghAssessment: assessmentIdMatch,
                },
            },
            {
                $lookup: {
                    from: "users",
                    localField: "user",
                    foreignField: "_id",
                    as: "student",
                },
            },
            {
                $unwind: {
                    path: "$student",
                    preserveNullAndEmptyArrays: false,
                },
            },
        ];

        if (req.user.accountType === "JuniorCollegeAdmin") {
            user = await JuniorCollegeAdmin.findById(req.user.id);
            if (hasJuniorAdminDepartmentRestrictions(user)) {
                pipeline.push({
                    $match: {
                        "student.department": {
                            $in: getJuniorAdminAuthorizedDepartments(user),
                        },
                    },
                });
            }
        }

        pipeline.push(
            {
                $addFields: {
                    percentage: {
                        $cond: [
                            { $eq: ["$totalMarks", 0] },
                            0,
                            {
                                $multiply: [
                                    { $divide: ["$obtainedMarks", "$totalMarks"] },
                                    100,
                                ],
                            },
                        ],
                    },
                },
            },
            {
                $group: {
                    _id: {
                        $ifNull: ["$student.department", "Unknown"],
                    },
                    totalPassed: {
                        $sum: {
                            $cond: [{ $gte: ["$percentage", 70] }, 1, 0],
                        },
                    },
                    total: {
                        $sum: 1,
                    },
                },
            },
            {
                // 🔥 SORT HERE (top departments first)
                $sort: {
                    totalPassed: -1, // tie-breaker
                },
            },
        );

        const data = await AGHAssessmentResult.aggregate(pipeline);

        let formattedData = data?.map((value) => {
            let successRatePercentage =
                value?.total === 0 ? 0 : (value.totalPassed / value.total) * 100;

            let shortName =
                value?._id?.length > 5 ? `${value?._id?.slice(0, 5)}...` : value?._id;
            return {
                name: value?._id,
                shortName: shortName,
                passedStudents: value?.totalPassed,
                totalStudents: value?.total,
                failedStudents: value?.total - value.totalPassed,
                successRate: `${successRatePercentage.toFixed(2)}%`,
            };
        });

        return res.json({
            success: true,
            data: formattedData,
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.getCurrentlyRunningTestType = async (req, res) => {
    try {
        const now = new Date();
        let adminId = req.user.id;
        let authorizedDepartments = [];

        if (req.user.accountType === "JuniorCollegeAdmin") {
            const juniorAdmin = await JuniorCollegeAdmin.findById(req.user.id).lean();

            if (!juniorAdmin) {
                return res.status(404).json({
                    success: false,
                    message: "User not found",
                });
            }

            adminId = juniorAdmin.parentAdmin;

            if (hasJuniorAdminDepartmentRestrictions(juniorAdmin)) {
                authorizedDepartments = getJuniorAdminAuthorizedDepartments(juniorAdmin);
            }
        }

        const pipeline = [
            {
                $match: {
                    admin: new mongoose.Types.ObjectId(adminId),
                    startDateTime: { $lte: now },
                    endDateTime: { $gte: now },
                },
            },
        ];

        if (authorizedDepartments.length) {
            pipeline.push(
                {
                    $lookup: {
                        from: "users",
                        localField: "scheduledForUsers",
                        foreignField: "_id",
                        as: "student",
                    },
                },
                { $unwind: "$student" },
                {
                    $match: {
                        "student.department": { $in: authorizedDepartments },
                    },
                },
            );
        }

        const aghAssessment = await AGHAssessment.aggregate(pipeline);

        const testTypes = [];
        if (aghAssessment?.length) testTypes.push("agh-assessment");

        return res.status(200).json({
            message: "Live test details",
            testType: testTypes[0] || "",
            listOfTopicsOnWhichTestsLive: testTypes,
        });
    } catch (err) {
        return res.status(500).json({
            message: "Internal server error",
            error: err?.message,
        });
    }
};