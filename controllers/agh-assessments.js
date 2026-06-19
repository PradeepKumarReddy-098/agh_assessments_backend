const mongoose = require("mongoose");
//const { differenceInSeconds } = require("date-fns/differenceInSeconds");
const {
    differenceInSeconds,
    intervalToDuration,
    differenceInMilliseconds,
} = require("date-fns");
const Admin = require("../models/Admin");
const AGHAssessment = require("../models/agh-assessments/agh-assessments");
const GroupedAGHAssessment = require("../models/agh-assessments/grouped-agh-assessments");
const AGHOnProgressAssessment = require("../models/agh-assessments/onProgressAssessments");
const AGHAssessmentResult = require("../models/agh-assessments/agh-assessment-results");
const DailyProgress = require("../models/dailyProgress");
const DeletedAGHAssessment = require("../models/agh-assessments/deleted-agh-assessment");
const Code = require("../models/Practice-portal/code");
const CodingProblemTestcases = require("../models/Practice-portal/codingProblemTestcases");
const MCQQuestion = require("../models/Questions");
const User = require("../models/User");
const { uploadImageToCloudinary } = require("../utils/imageUploader");
const {
    seperateQuestionsBasedOnLevel,
    getRandomQuestions,
} = require("../utils/helper");
const ExcelJS = require("exceljs");

const mailSender = require("../utils/mailSender");
const testScheduledMail = require("../mail/testScheduleMail");
const testEndTimeExtendedMail = require("../mail/testEndTimeExtendedMail");

const normalizeFilterValue = (value) => {
    if (value === undefined || value === null) return "";
    return String(value).trim();
};

const formatDate = (date) =>
    new Date(date).toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
    });

const formatTime = (date) =>
    new Date(date).toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
    });

const buildTemplateData = (assessment) => ({
    startdate: formatDate(assessment.startDateTime),
    enddate: formatDate(assessment.endDateTime),
    starttime: formatTime(assessment.startDateTime),
    endtime: formatTime(assessment.endDateTime),
});

const sendAssessmentRescheduleEmails = async (userIds, assessment) => {
    try {
        const users = await User.find({ _id: { $in: userIds } }).select("email");
        const templateData = buildTemplateData(assessment);
        const html = testScheduledMail({
            ...templateData,
            title: "📅 Your Test Has Been Rescheduled",
        });
        const subject = `Assessment Rescheduled: ${assessment.name}`;

        await Promise.allSettled(
            users
                .filter((u) => u.email)
                .map((u) => mailSender(u.email, subject, html)),
        );
    } catch (err) {
        console.error("sendAssessmentRescheduleEmails error:", err.message);
    }
};

const sendAssessmentScheduleEmails = async (userIds, assessment) => {
    try {
        const users = await User.find({ _id: { $in: userIds } }).select("email");
        const html = testScheduledMail(buildTemplateData(assessment));
        const subject = `Assessment Scheduled: ${assessment.name}`;

        await Promise.allSettled(
            users
                .filter((u) => u.email)
                .map((u) => mailSender(u.email, subject, html)),
        );
    } catch (err) {
        console.error("sendAssessmentScheduleEmails error:", err.message);
    }
};

const sendEndTimeExtendedEmails = async (assessment) => {
    try {
        const pendingUserIds = assessment.usersWhoNotCompleted;
        if (!pendingUserIds?.length) return;

        const users = await User.find({ _id: { $in: pendingUserIds } }).select(
            "email",
        );
        const html = testEndTimeExtendedMail({
            testName: assessment.name,
            enddate: formatDate(assessment.endDateTime),
            endtime: formatTime(assessment.endDateTime),
        });
        const subject = `Test Deadline Extended: ${assessment.name}`;

        await Promise.allSettled(
            users
                .filter((u) => u.email)
                .map((u) => mailSender(u.email, subject, html)),
        );
    } catch (err) {
        console.error("sendEndTimeExtendedEmails error:", err.message);
    }
};

const escapeRegex = (value = "") =>
    value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getJuniorAdminAuthorizedDepartments = (req) =>
    Array.isArray(req?.user?.authorizedDepartments)
        ? req.user.authorizedDepartments
            .map((department) => normalizeFilterValue(department))
            .filter(Boolean)
        : [];

const isJuniorCollegeAdmin = (req) =>
    req?.user?.accountType === "JuniorCollegeAdmin";

const userMatchesJuniorAdminDepartmentScope = (user, req) => {
    if (!isJuniorCollegeAdmin(req)) {
        return true;
    }

    const authorizedDepartments = getJuniorAdminAuthorizedDepartments(req);
    return authorizedDepartments.some(
        (department) =>
            department.toLowerCase() ===
            normalizeFilterValue(user?.department).toLowerCase(),
    );
};

const applyJuniorAdminDepartmentScopeToUsers = (users = [], req) =>
    Array.isArray(users)
        ? users.filter((user) => userMatchesJuniorAdminDepartmentScope(user, req))
        : [];

const getAghCreatedByRole = (accountType) =>
    accountType === "SuperAdmin" ? "superadmin" : "admin";

const incrementAghAssessmentDailyProgress = async (userId, collegeName) => {
    if (!collegeName) return null;

    const admin = await Admin.findOne({ collegeName }).select("_id");

    if (!admin?._id) return null;

    const dateOnly = new Date().toISOString().split("T")[0];
    const dailyProgressQuery = DailyProgress.findOneAndUpdate(
        {
            userDetails: userId,
            today: dateOnly,
            adminDetails: admin._id,
        },
        {
            $inc: {
                noOfAttempts: 1,
                aghAssessmentsCompleted: 1,
            },
            $setOnInsert: {
                userDetails: userId,
                today: dateOnly,
                adminDetails: admin._id,
            },
        },
        {
            new: true,
            upsert: true,
        },
    );
    return dailyProgressQuery;
};

const getJuniorAdminVisibleAssessmentFilter = async (req) => {
    if (!isJuniorCollegeAdmin(req)) {
        return {};
    }

    const authorizedDepartments = getJuniorAdminAuthorizedDepartments(req);

    if (authorizedDepartments.length === 0) {
        return {
            scheduledForUsers: {
                $in: [],
            },
        };
    }

    const allowedStudentIds = await User.distinct("_id", {
        collegeName: req?.user?.collegeName,
        department: { $in: authorizedDepartments },
    });

    let payload = {
        scheduledForUsers: {
            $in: allowedStudentIds,
        },
    };

    if (req.query.assessmentType) {
        payload.assessmentType = req.query.assessmentType;
    }

    return payload;
};

const userMatchesAssessmentFilters = (user, filters = {}) => {
    const departmentFilter = normalizeFilterValue(filters.department);
    const yearFilter = normalizeFilterValue(filters.year);

    if (
        departmentFilter &&
        normalizeFilterValue(user?.department).toLowerCase() !==
        departmentFilter.toLowerCase()
    ) {
        return false;
    }

    if (yearFilter && normalizeFilterValue(user?.year) !== yearFilter) {
        return false;
    }

    return true;
};

const getAssessmentUserFilterOptions = (assessment) => {
    const allUsers = [
        ...(assessment?.scheduledForUsers || []),
        ...(assessment?.usersWhoNotCompleted || []),
        ...(assessment?.usersWhoCompleted || []),
        ...(assessment?.usersWhoAttempting || []),
    ];

    const uniqueUsers = Array.from(
        new Map(
            allUsers
                .filter((user) => user?._id)
                .map((user) => [user._id.toString(), user]),
        ).values(),
    );

    const departments = Array.from(
        new Set(
            uniqueUsers
                .map((user) => normalizeFilterValue(user.department))
                .filter(Boolean),
        ),
    ).sort((a, b) => a.localeCompare(b));

    const years = Array.from(
        new Set(
            uniqueUsers
                .map((user) => normalizeFilterValue(user.year))
                .filter(Boolean),
        ),
    ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    return { departments, years };
};

const filterAssessmentUserBuckets = (assessment, filters = {}) => {
    const userFields = [
        "scheduledForUsers",
        "usersWhoNotCompleted",
        "usersWhoCompleted",
        "usersWhoAttempting",
    ];

    for (const field of userFields) {
        if (Array.isArray(assessment[field])) {
            assessment[field] = assessment[field].filter((user) =>
                userMatchesAssessmentFilters(user, filters),
            );
        }
    }

    return assessment;
};

const normalizeMcqAnswer = (value) =>
    String(value || "")
        .trim()
        .toLowerCase();

const MCQ_IMAGE_FIELDS = [
    "questionImage",
    "optionAImage",
    "optionBImage",
    "optionCImage",
    "optionDImage",
];

const getInlineMcqImageFieldName = (sectionIndex, mcqIndex, imageField) =>
    `sections_${sectionIndex}_newMcqProblems_${mcqIndex}_${imageField}`;

const parseAssessmentRequestBody = (req) => {
    if (!req.body?.assessmentData) {
        return req.body;
    }

    return JSON.parse(req.body.assessmentData);
};

const getUploadedFile = (files, fieldName) => {
    const uploadedFile = files?.[fieldName];

    if (Array.isArray(uploadedFile)) {
        return uploadedFile[0];
    }

    return uploadedFile;
};

const attachInlineMcqImageUrls = async (sections = [], files = {}) => {
    for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
        const newMcqProblems = Array.isArray(sections[sectionIndex].newMcqProblems)
            ? sections[sectionIndex].newMcqProblems
            : [];

        for (let mcqIndex = 0; mcqIndex < newMcqProblems.length; mcqIndex++) {
            const mcq = newMcqProblems[mcqIndex];

            for (const imageField of MCQ_IMAGE_FIELDS) {
                const fileName = getInlineMcqImageFieldName(
                    sectionIndex,
                    mcqIndex,
                    imageField,
                );
                const uploadedFile = getUploadedFile(files, fileName);

                if (uploadedFile) {
                    const uploadedImage = await uploadImageToCloudinary(
                        uploadedFile,
                        process.env.FOLDER_NAME,
                    );
                    mcq[imageField] = uploadedImage.secure_url;
                } else if (!mcq[imageField]) {
                    mcq[imageField] = "null_url";
                }
            }
        }
    }

    return sections;
};

const getGroupInlineMcqImageFieldName = (
    assessmentIndex,
    sectionIndex,
    mcqIndex,
    imageField,
) =>
    `newAssessments_${assessmentIndex}_sections_${sectionIndex}_newMcqProblems_${mcqIndex}_${imageField}`;

const attachGroupInlineMcqImageUrls = async (
    newAssessments = [],
    files = {},
) => {
    for (let aIdx = 0; aIdx < newAssessments.length; aIdx++) {
        const sections = Array.isArray(newAssessments[aIdx].sections)
            ? newAssessments[aIdx].sections
            : [];

        for (let sIdx = 0; sIdx < sections.length; sIdx++) {
            const newMcqProblems = Array.isArray(sections[sIdx].newMcqProblems)
                ? sections[sIdx].newMcqProblems
                : [];

            for (let mIdx = 0; mIdx < newMcqProblems.length; mIdx++) {
                const mcq = newMcqProblems[mIdx];

                for (const imageField of MCQ_IMAGE_FIELDS) {
                    const fileName = getGroupInlineMcqImageFieldName(
                        aIdx,
                        sIdx,
                        mIdx,
                        imageField,
                    );
                    const uploadedFile = getUploadedFile(files, fileName);

                    if (uploadedFile) {
                        const uploadedImage = await uploadImageToCloudinary(
                            uploadedFile,
                            process.env.FOLDER_NAME,
                        );
                        mcq[imageField] = uploadedImage.secure_url;
                    } else if (!mcq[imageField]) {
                        mcq[imageField] = "null_url";
                    }
                }
            }
        }
    }

    return newAssessments;
};

const createInlineMcqQuestions = async (sections = [], createdBy, session) => {
    const normalizedSections = [];

    for (const section of sections) {
        const newMcqProblems = Array.isArray(section.newMcqProblems)
            ? section.newMcqProblems
            : [];

        const createdMcqIds = [];

        for (const mcq of newMcqProblems) {
            const question = String(mcq.question || "").trim();
            const optionA = String(mcq.optionA || "").trim();
            const optionB = String(mcq.optionB || "").trim();
            const optionC = String(mcq.optionC || "").trim();
            const optionD = String(mcq.optionD || "").trim();
            const correctAnswer = normalizeMcqAnswer(mcq.correctAnswer);
            const questionLevel = String(
                mcq.questionLevel || mcq.difficulty || "Easy",
            ).trim();

            if (
                !question ||
                !optionA ||
                !optionB ||
                !optionC ||
                !optionD ||
                !["a", "b", "c", "d"].includes(correctAnswer)
            ) {
                throw new Error(
                    `Invalid MCQ form data in section "${section.name || "Untitled"}"`,
                );
            }

            const [createdQuestion] = await MCQQuestion.create(
                [
                    {
                        question,
                        questionImage: mcq.questionImage || "null_url",
                        optionA,
                        optionAImage: mcq.optionAImage || "null_url",
                        optionB,
                        optionBImage: mcq.optionBImage || "null_url",
                        optionC,
                        optionCImage: mcq.optionCImage || "null_url",
                        optionD,
                        optionDImage: mcq.optionDImage || "null_url",
                        correctAnswer,
                        explanation: mcq.explanation || "",
                        questionLevel,
                        questioncreatedBy: createdBy,
                    },
                ],
                { session },
            );

            createdMcqIds.push(createdQuestion._id);
        }

        const { newMcqProblems: _newMcqProblems, ...restSection } = section;

        normalizedSections.push({
            ...restSection,
            mcqProblems: [...(restSection.mcqProblems || []), ...createdMcqIds],
        });
    }

    return normalizedSections;
};

// CREATE
exports.createAssessment = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();
        const requestBody = parseAssessmentRequestBody(req);

        const {
            name,
            duration,
            sections,
            startDateTime,
            endDateTime,
            scheduledForUsers,
            isSectionWise,
        } = requestBody;

        // ---------- Basic validations ----------
        if (!name || !duration) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Assessment name and duration are required",
            });
        }

        if (scheduledForUsers.length === 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "No user selected",
            });
        }

        if (!startDateTime || !endDateTime) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Start date and End date are required",
            });
        }

        if (new Date(startDateTime) >= new Date(endDateTime)) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Start time must be before End time",
            });
        }

        // ---------- Section validations ----------
        if (!sections || sections.length === 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "At least one section is required",
            });
        }

        for (const section of sections) {
            if (!section.name) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: "Section name is required",
                });
            }
            if (
                isSectionWise === "yes" &&
                (!section.sectionDuration || section.sectionDuration < 1)
            ) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `Section duration is required for section "${section.name}"`,
                });
            }

            // validate coding config
            const codingTotal =
                (section.codingProblemsGetOnTest?.easy || 0) +
                (section.codingProblemsGetOnTest?.medium || 0) +
                (section.codingProblemsGetOnTest?.hard || 0);

            if (
                codingTotal >
                (section.codingProblems ? section.codingProblems.length : 0)
            ) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `Coding questions config exceeds selected questions in section ${section.name}`,
                });
            }

            // validate mcq config
            const mcqTotal =
                (section.mcqProblemsGetOnTest?.easy || 0) +
                (section.mcqProblemsGetOnTest?.medium || 0) +
                (section.mcqProblemsGetOnTest?.hard || 0);
            const availableMcqTotal =
                (section.mcqProblems ? section.mcqProblems.length : 0) +
                (section.newMcqProblems ? section.newMcqProblems.length : 0);

            if (mcqTotal > availableMcqTotal) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `MCQ questions config exceeds selected questions in section ${section.name}`,
                });
            }

            // validate sql config
            const sqlTotal =
                (section.sqlProblemsGetOnTest?.easy || 0) +
                (section.sqlProblemsGetOnTest?.medium || 0) +
                (section.sqlProblemsGetOnTest?.hard || 0);

            if (sqlTotal > (section.sqlProblems ? section.sqlProblems.length : 0)) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `SQL questions config exceeds selected questions in section ${section.name}`,
                });
            }
        }

        const sectionsWithImageUrls = await attachInlineMcqImageUrls(
            sections,
            req.files,
        );
        const sectionsWithInlineMcqs = await createInlineMcqQuestions(
            sectionsWithImageUrls,
            req.user.id,
            session,
        );
        const timerRunType = isSectionWise === "yes" ? "Section" : "Assessment";

        const admin = await Admin.findById(req?.user?.id)
            .select("totalTabSwitches")
            .session(session);

        const effectiveAdminId =
            requestBody.adminId || req.body.adminId || req.user.id;
        const assessmentObject = {
            ...requestBody,
            sections: sectionsWithInlineMcqs,
            timerRunType,
            usersWhoNotCompleted: requestBody.scheduledForUsers,
            admin: effectiveAdminId,
            createdBy: getAghCreatedByRole(req?.user?.accountType),
        };

        if (admin?.totalTabSwitches > -1) {
            assessmentObject.maxViolationsAllowed = admin?.totalTabSwitches;
        }

        // ---------- Create assessment ----------
        const [assessment] = await AGHAssessment.create([assessmentObject], {
            session,
        });

        if (mongoose.Types.ObjectId.isValid(effectiveAdminId)) {
            await Admin.findByIdAndUpdate(
                effectiveAdminId,
                { $addToSet: { aghAssessments: assessment._id } },
                { session },
            );
        }

        await session.commitTransaction();
        session.endSession();

        sendAssessmentScheduleEmails(requestBody.scheduledForUsers, assessment);

        res.status(201).json({
            success: true,
            data: assessment,
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.log("Error in createAssessment:", error);

        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

exports.getAllAssessments = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;

        const skip = (page - 1) * limit;

        const payload = {};

        if (Array.isArray(adminIds) && adminIds.length > 0) {
            payload.admin = {
                $in: adminIds,
            };
        }

        if (search > 0) {
            payload.name = new RegExp(search, "i");
        }

        const total = await AGHAssessment.countDocuments(payload);

        const assessments = await AGHAssessment.find(payload)
            .populate("admin", "collegeName")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        res.status(200).json({
            success: true,
            data: assessments,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

exports.getAllAssessmentsOfAnAdmin = async (req, res) => {
    try {
        // userId is admin id
        const adminId = req.query.userId;

        if (!adminId) {
            return res.status(400).json({
                success: false,
                message: "missing required fields",
            });
        }

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;
        const search = normalizeFilterValue(req.query.search);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);
        const groupType = normalizeFilterValue(req.query.groupType);
        const searchRegex = search ? new RegExp(search, "i") : null;

        if (req?.user?.accountType === "Admin") {
            const matchStage = { admin: new mongoose.Types.ObjectId(adminId) };

            const groupedMatchStage = {
                ...matchStage,
                groupId: { $ne: null },
            };

            if (assessmentType) {
                groupedMatchStage.assessmentType = assessmentType;
            }

            const standaloneMatchStage = {
                ...matchStage,
                $or: [{ groupId: null }, { groupId: { $exists: false } }],
            };

            if (assessmentType) {
                standaloneMatchStage.assessmentType = assessmentType;
            }

            const afterProjectMatch = {};

            if (groupType === "grouped") {
                afterProjectMatch.type = "group";
            }

            if (groupType === "non-grouped") {
                afterProjectMatch.type = "test";
            }

            if (searchRegex) {
                afterProjectMatch.$or = [
                    { name: searchRegex },
                    { "tests.name": searchRegex },
                ];
            }

            const commonPipeline = [
                {
                    $facet: {
                        grouped: [
                            { $match: groupedMatchStage },
                            {
                                $lookup: {
                                    from: "grouped_agh_assessments",
                                    localField: "groupId",
                                    foreignField: "_id",
                                    as: "group",
                                },
                            },
                            { $unwind: "$group" },
                            {
                                $group: {
                                    _id: "$groupId",
                                    name: { $first: "$group.name" },
                                    tests: {
                                        $push: {
                                            _id: "$_id",
                                            name: "$name",
                                            assessmentType: "$assessmentType",
                                            duration: "$duration",
                                            timerRunType: "$timerRunType",
                                            startDateTime: "$startDateTime",
                                            endDateTime: "$endDateTime",
                                            sections: "$sections",
                                            isResultPublished: "$isResultPublished",
                                            groupId: "$groupId",
                                        },
                                    },
                                    assessmentTypes: { $addToSet: "$assessmentType" },
                                },
                            },
                            {
                                $project: {
                                    _id: 1,
                                    type: { $literal: "group" },
                                    name: 1,
                                    tests: 1,
                                    assessmentTypes: 1,
                                    startDateTime: { $arrayElemAt: ["$tests.startDateTime", -1] },
                                    endDateTime: { $arrayElemAt: ["$tests.endDateTime", -1] },
                                    groupId: "$_id",
                                },
                            },
                        ],
                        standalone: [
                            { $match: standaloneMatchStage },
                            {
                                $project: {
                                    _id: 1,
                                    type: { $literal: "test" },
                                    name: "$name",
                                    assessmentType: "$assessmentType",
                                    duration: 1,
                                    timerRunType: 1,
                                    startDateTime: 1,
                                    endDateTime: 1,
                                    sections: 1,
                                    groupId: 1,
                                    isResultPublished: 1,
                                },
                            },
                        ],
                    },
                },
                {
                    $project: {
                        data: { $concatArrays: ["$grouped", "$standalone"] },
                    },
                },
                { $unwind: "$data" },
                { $replaceRoot: { newRoot: "$data" } },
                ...(Object.keys(afterProjectMatch).length > 0
                    ? [{ $match: afterProjectMatch }]
                    : []),
                { $sort: { startDateTime: -1 } },
            ];

            const [countResult] = await AGHAssessment.aggregate([
                ...commonPipeline,
                { $count: "total" },
            ]);

            const total = countResult?.total || 0;

            const assessments = await AGHAssessment.aggregate([
                ...commonPipeline,
                { $skip: skip },
                { $limit: limit },
            ]);

            return res.status(200).json({
                success: true,
                data: assessments,
                pagination: {
                    total,
                    page,
                    limit,
                    totalPages: Math.ceil(total / limit),
                    hasNextPage: page * limit < total,
                    hasPrevPage: page > 1,
                },
            });
        }

        const assessmentFilter = {
            admin: adminId,
            ...(await getJuniorAdminVisibleAssessmentFilter(req)),
        };

        const total = await AGHAssessment.countDocuments(assessmentFilter);

        const assessments = await AGHAssessment.find(assessmentFilter)
            .sort({ startDateTime: -1 })
            .skip(skip)
            .limit(limit);

        res.status(200).json({
            success: true,
            data: assessments,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

exports.getAssessmentById = async (req, res) => {
    try {
        const { id } = req.params;
        const { mode } = req.query; // edit or view
        const { department, year } = req.query;

        let query = AGHAssessment.findById(id)
            .populate("sections.codingProblems")
            .populate("sections.sqlProblems")
            .populate("sections.mcqProblems")
            .populate(
                "scheduledForUsers",
                "firstName lastName email collegeRollNumber year ugOrPg department",
            );

        // Only populate these if NOT edit mode
        if (mode !== "edit") {
            query = query
                .populate(
                    "usersWhoNotCompleted",
                    "firstName lastName email collegeRollNumber year ugOrPg department",
                )
                .populate(
                    "usersWhoCompleted",
                    "firstName lastName email collegeRollNumber year ugOrPg department",
                )
                .populate(
                    "usersWhoAttempting",
                    "firstName lastName email collegeRollNumber year ugOrPg department",
                );
        }

        const assessment = await query.lean();

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        assessment.scheduledForUsers = applyJuniorAdminDepartmentScopeToUsers(
            assessment.scheduledForUsers,
            req,
        );
        if (mode !== "edit") {
            assessment.usersWhoNotCompleted = applyJuniorAdminDepartmentScopeToUsers(
                assessment.usersWhoNotCompleted,
                req,
            );
            assessment.usersWhoCompleted = applyJuniorAdminDepartmentScopeToUsers(
                assessment.usersWhoCompleted,
                req,
            );
            assessment.usersWhoAttempting = applyJuniorAdminDepartmentScopeToUsers(
                assessment.usersWhoAttempting,
                req,
            );
        }

        const filterOptions = getAssessmentUserFilterOptions(assessment);
        filterAssessmentUserBuckets(assessment, { department, year });

        res.status(200).json({
            success: true,
            data: {
                ...assessment,
                filterOptions,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

exports.updateAssessment = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();
        const requestBody = parseAssessmentRequestBody(req);

        const assessment = await AGHAssessment.findById(req.params.id).session(
            session,
        );

        const { scheduledForUsers, sections } = requestBody;

        if (!assessment) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        if (
            req?.user?.accountType === "SuperAdmin" &&
            assessment.createdBy === "admin"
        ) {
            await session.abortTransaction();
            session.endSession();
            return res.status(403).json({
                success: false,
                message: "Super admin cannot edit assessments created by admins",
            });
        }

        if (scheduledForUsers?.length === 0) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "No user selected",
            });
        }

        const now = new Date();

        if (now > assessment.startDateTime) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Assessment cannot be edited after start time",
            });
        }

        const sectionsWithImageUrls = await attachInlineMcqImageUrls(
            sections || [],
            req.files,
        );
        const sectionsWithInlineMcqs = await createInlineMcqQuestions(
            sectionsWithImageUrls,
            req.user.id,
            session,
        );

        const updatedAssessment = await AGHAssessment.findByIdAndUpdate(
            req.params.id,
            {
                ...requestBody,
                sections: sectionsWithInlineMcqs,
                usersWhoNotCompleted: requestBody.scheduledForUsers,
            },
            { new: true, runValidators: true, session },
        );

        await session.commitTransaction();
        session.endSession();

        const startChanged =
            requestBody.startDateTime &&
            new Date(requestBody.startDateTime).getTime() !==
            new Date(assessment.startDateTime).getTime();
        const endChanged =
            requestBody.endDateTime &&
            new Date(requestBody.endDateTime).getTime() !==
            new Date(assessment.endDateTime).getTime();
        const timeChanged = startChanged || endChanged;

        const oldUserIds = new Set(
            assessment.scheduledForUsers.map((id) => id.toString()),
        );
        const newlyAddedUsers = (updatedAssessment.scheduledForUsers || []).filter(
            (id) => !oldUserIds.has(id.toString()),
        );
        const existingUsers = (updatedAssessment.scheduledForUsers || []).filter(
            (id) => oldUserIds.has(id.toString()),
        );

        if (timeChanged && existingUsers.length > 0) {
            sendAssessmentRescheduleEmails(existingUsers, updatedAssessment);
        }
        if (newlyAddedUsers.length > 0) {
            sendAssessmentScheduleEmails(newlyAddedUsers, updatedAssessment);
        }

        res.status(200).json({
            success: true,
            data: updatedAssessment,
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        res.status(500).json({
            success: false,
            message: error.message,
        });
    }
};

exports.changeResultStatus = async (req, res) => {
    try {
        const { status } = req.body;

        const assessment = await AGHAssessment.findById(req.params.id);

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        await AGHAssessment.findByIdAndUpdate(req.params.id, {
            isResultPublished: status,
        });

        res.status(200).json({
            success: true,
            message: "Status change successful",
            data: {
                isResultPublished: status,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || "Error while change status",
        });
    }
};

// below api to delete user result , after delete user can reattempt test if test is not ended.

exports.deleteAghAssessmentResultOfUser = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const { id: assessmentId } = req.params;
        const { resultId, studentId } = req.body;

        // ✅ 1. Validate required fields
        if (!assessmentId || !resultId || !studentId) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "assessmentId, resultId and studentId are required",
            });
        }

        // ✅ 2. Validate ObjectIds
        if (
            !mongoose.Types.ObjectId.isValid(assessmentId) ||
            !mongoose.Types.ObjectId.isValid(resultId) ||
            !mongoose.Types.ObjectId.isValid(studentId)
        ) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Invalid ID format",
            });
        }

        // ✅ 3. Fetch assessment
        const assessment =
            await AGHAssessment.findById(assessmentId).session(session);
        if (!assessment) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        // ✅ 4. Check endDateTime condition
        if (
            assessment.endDateTime &&
            new Date(assessment.endDateTime) <= new Date()
        ) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Cannot delete result after assessment end",
            });
        }

        // ✅ 5. Check result exists
        const result =
            await AGHAssessmentResult.findById(resultId).session(session);
        if (!result) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Result not found",
            });
        }

        // ✅ 6. Ensure result belongs to assessment
        if (result.scheduledAghAssessment?.toString() !== assessmentId) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Result does not belong to this assessment",
            });
        }

        // ✅ 7. Update assessment lists (FIXED)
        await AGHAssessment.findByIdAndUpdate(
            assessmentId,
            {
                $pull: { usersWhoCompleted: studentId },
                $addToSet: {
                    usersWhoNotCompleted: studentId,
                    usersWhoGotReattempt: studentId,
                },
            },
            { session },
        );

        // ✅ 8. Delete result
        await AGHAssessmentResult.findByIdAndDelete(resultId, { session });

        await session.commitTransaction();
        session.endSession();

        // ✅ 9. Success response
        return res.status(200).json({
            success: true,
            message: "Result deleted and user moved to not completed",
        });
    } catch (err) {
        await session.abortTransaction();
        session.endSession();
        console.error("Delete AGH Result Error:", err);

        return res.status(500).json({
            success: false,
            message: err.message || "Internal server error",
        });
    }
};

// used user admin want to add new student after test start.
exports.getNotSelectedStudents = async (req, res) => {
    try {
        const {
            page = 1,
            limit = 20,
            search = "",
            departments = [],
            batches = [],
            year = "",
            ugOrPg = "",
            collegeName = "",
            selectAll = false,
        } = req.query;

        const { id } = req.params;

        const aghAssessment =
            await AGHAssessment.findById(id).select("scheduledForUsers");

        const query = {
            _id: {
                $nin: aghAssessment.scheduledForUsers,
            },
        };

        if (collegeName) {
            query.collegeName = new RegExp(collegeName, "i");
        }

        // 🔎 Search
        if (search) {
            query.$or = [
                { firstName: { $regex: search, $options: "i" } },
                { lastName: { $regex: search, $options: "i" } },
                { email: { $regex: search, $options: "i" } },
                { collegeRollNumber: { $regex: search, $options: "i" } },
            ];
        }

        // 🎓 Filters
        if (departments?.length > 0) {
            query.department = { $in: departments };
        }

        if (batches?.length > 0) {
            query.collegeBatch = { $in: batches };
        }

        if (year) query.year = year;
        if (ugOrPg) query.ugOrPg = ugOrPg;

        if (isJuniorCollegeAdmin(req)) {
            const authorizedDepartments = getJuniorAdminAuthorizedDepartments(req);
            if (query.department?.$in) {
                query.department = {
                    $in: query.department.$in.filter((department) =>
                        authorizedDepartments.includes(normalizeFilterValue(department)),
                    ),
                };
            } else {
                query.department = { $in: authorizedDepartments };
            }
        }

        let students;
        let total;

        // ⭐ If selectAll → return all filtered students
        if (selectAll === "true") {
            students = await User.find(query)
                .select(
                    "firstName lastName email collegeRollNumber department year ugOrPg",
                )
                .sort({ firstName: 1 })
                .lean();

            total = students.length;

            return res.status(200).json({
                success: true,
                students,
                pagination: {
                    total,
                    page: 1,
                    limit: total,
                    hasNextPage: false,
                    nextPage: null,
                },
            });
        }

        // Normal paginated query
        const skip = (page - 1) * limit;

        students = await User.find(query)
            .select(
                "firstName lastName email collegeRollNumber department year ugOrPg",
            )
            .sort({ firstName: 1 })
            .skip(skip)
            .limit(Number(limit))
            .lean();

        total = await User.countDocuments(query);

        return res.status(200).json({
            success: true,
            students,
            pagination: {
                total,
                page: Number(page),
                limit: Number(limit),
                hasNextPage: skip + students.length < total,
                nextPage: skip + students.length < total ? Number(page) + 1 : null,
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

// only responsible to add new students
exports.updateStudentsList = async (req, res) => {
    try {
        const { id } = req.params;
        const { extraScheduledForUsers } = req.body;

        if (!extraScheduledForUsers || extraScheduledForUsers.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No users provided",
            });
        }

        const assessment = await AGHAssessment.findById(id).select(
            "name endDateTime startDateTime duration",
        );

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        const now = new Date();

        // ❌ Restrict update after start
        if (now > assessment.endDateTime) {
            return res.status(400).json({
                success: false,
                message: "Cannot add students after assessment has ended",
            });
        }

        if (isJuniorCollegeAdmin(req)) {
            const allowedStudentCount = await User.countDocuments({
                _id: { $in: extraScheduledForUsers },
                department: { $in: getJuniorAdminAuthorizedDepartments(req) },
            });

            if (allowedStudentCount !== extraScheduledForUsers.length) {
                return res.status(403).json({
                    success: false,
                    message:
                        "Junior college admin can add students only from assigned departments",
                });
            }
        }

        const updateAssessment = await AGHAssessment.findByIdAndUpdate(id, {
            $addToSet: {
                scheduledForUsers: { $each: extraScheduledForUsers },
                usersWhoNotCompleted: { $each: extraScheduledForUsers },
            },
        });

        sendAssessmentScheduleEmails(extraScheduledForUsers, assessment);

        return res.status(200).json({
            success: true,
            message: "Students list updated successfully",
            data: {
                _id: updateAssessment._id,
                scheduledForUsers: updateAssessment.scheduledForUsers,
                usersWhoNotCompleted: updateAssessment.usersWhoNotCompleted,
            },
        });
    } catch (error) {
        console.error("Update Students List Error:", error);
        return res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

exports.updateAssessmentEndDateTime = async (req, res) => {
    try {
        const { id } = req.params;
        const { endDateTime } = req.body;

        if (!endDateTime) {
            return res.status(400).json({
                success: false,
                message: "End date/time is required",
            });
        }

        const newEndDateTime = new Date(endDateTime);

        if (Number.isNaN(newEndDateTime.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Invalid end date/time",
            });
        }

        const assessment = await AGHAssessment.findById(id);

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        if (newEndDateTime <= new Date(assessment.startDateTime)) {
            return res.status(400).json({
                success: false,
                message: "End date/time must be after start date/time",
            });
        }

        if (newEndDateTime <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "End date/time must be in the future",
            });
        }

        const oldEndDateTime = assessment.endDateTime;
        assessment.endDateTime = newEndDateTime;

        const updatedAssessment = await assessment.save();

        const endChanged =
            new Date(oldEndDateTime).getTime() !==
            new Date(updatedAssessment.endDateTime).getTime();

        if (endChanged) {
            sendEndTimeExtendedEmails(updatedAssessment);
        }

        return res.status(200).json({
            success: true,
            message: "Assessment end date/time updated successfully",
            data: updatedAssessment,
        });
    } catch (error) {
        console.error("updateAssessmentEndDateTime error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update assessment end date/time",
            error: error.message,
        });
    }
};

exports.deleteAssessment = async (req, res) => {
    try {
        const assessmentId = req.params.id;
        const isSuperAdmin = req.user?.accountType === "SuperAdmin";

        const assessment = isSuperAdmin
            ? await AGHAssessment.findById(assessmentId)
            : await AGHAssessment.findOne({
                _id: assessmentId,
                admin: req.user.id,
            });

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        const adminId = assessment.admin || req.user.id;

        if (assessment.usersWhoAttempting.length > 0) {
            let message =
                assessment.usersWhoAttempting.length === 1
                    ? "1 User is attempting test"
                    : `${assessment.usersWhoAttempting.length} Users are attempting test`;

            return res.status(400).json({
                success: false,
                message: `Can't delete now ${message}`,
            });
        }

        const assessmentObject = assessment.toObject();
        const results = await AGHAssessmentResult.find({
            scheduledAghAssessment: assessmentId,
        }).lean();

        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        await DeletedAGHAssessment.findOneAndUpdate(
            { assessmentId, admin: adminId },
            {
                assessmentId,
                admin: adminId,
                assessment: assessmentObject,
                results,
                deletedAt: new Date(),
                expiresAt,
            },
            { upsert: true, new: true, setDefaultsOnInsert: true },
        );

        const deleteResult = await AGHAssessmentResult.deleteMany({
            scheduledAghAssessment: assessmentId,
        });

        if (adminId) {
            await Admin.findByIdAndUpdate(adminId, {
                $pull: { aghAssessments: assessment._id },
            });
        }

        await assessment.deleteOne();

        res.status(200).json({
            success: true,
            message: "Assessment deleted successfully",
            data: {
                resultDeleted: deleteResult.deletedCount,
                assessmentId: assessmentId,
                undoAvailableUntil: expiresAt,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to delete assessment",
            error: error.message,
        });
    }
};

exports.undoDeleteAssessment = async (req, res) => {
    try {
        const assessmentId = req.params.id;
        const adminId = req.user.id;

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid assessment id",
            });
        }

        const deletedAssessment = await DeletedAGHAssessment.findOne({
            assessmentId,
            admin: adminId,
            expiresAt: { $gt: new Date() },
        }).lean();

        if (!deletedAssessment) {
            return res.status(404).json({
                success: false,
                message: "No deleted assessment available to undo",
            });
        }

        const existingAssessment =
            await AGHAssessment.findById(assessmentId).lean();
        if (existingAssessment) {
            return res.status(409).json({
                success: false,
                message: "Assessment is already restored",
            });
        }

        await AGHAssessment.collection.insertOne(deletedAssessment.assessment);

        if (deletedAssessment.results.length > 0) {
            await AGHAssessmentResult.collection.insertMany(
                deletedAssessment.results,
            );
        }

        await DeletedAGHAssessment.deleteOne({
            _id: deletedAssessment._id,
        });

        return res.status(200).json({
            success: true,
            message: "Assessment restored successfully",
            data: {
                assessmentId,
                resultsRestored: deletedAssessment.results.length,
            },
        });
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({
                success: false,
                message: "Assessment or results are already restored",
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to restore assessment",
            error: error.message,
        });
    }
};

exports.getStudentsResultOverivewListByTest = async (req, res) => {
    try {
        const { id } = req.params;
        const search = req?.query?.search || "";
        const { department, year } = req.query;
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;

        const skip = (page - 1) * limit;

        const query = {
            scheduledAghAssessment: id,
        };

        if (search) {
            query.$or = [
                { username: new RegExp(search, "ig") },
                { collegeRollNumber: new RegExp(search, "ig") },
            ];
        }

        const hasUserFilters =
            normalizeFilterValue(department) ||
            normalizeFilterValue(year) ||
            isJuniorCollegeAdmin(req);

        if (hasUserFilters) {
            const assessment = await AGHAssessment.findById(id)
                .select("usersWhoCompleted")
                .populate("usersWhoCompleted", "department year")
                .lean();

            if (!assessment) {
                return res.status(404).json({
                    success: false,
                    message: "Assessment not found",
                });
            }

            const filteredUserIds = (assessment.usersWhoCompleted || [])
                .filter((user) => userMatchesJuniorAdminDepartmentScope(user, req))
                .filter((user) =>
                    userMatchesAssessmentFilters(user, { department, year }),
                )
                .map((user) => user._id);

            query.user = {
                $in: filteredUserIds,
            };
        }

        let assessmentResults = await AGHAssessmentResult.find(query)
            .sort({ obtainedMarks: -1, timeTakenInMs: 1 })
            .skip(skip)
            .limit(limit)
            .lean()
            .select("-sections");

        const total = await AGHAssessmentResult.countDocuments(query);

        res.status(200).json({
            success: true,
            data: assessmentResults,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch scheduled assessments",
            error: error.message,
        });
    }
};

exports.exportStudentsExcel = async (req, res) => {
    try {
        const { id } = req.params;
        const { activeTab, department, year } = req.query;

        if (!activeTab) {
            return res.status(400).json({
                success: false,
                message: "activeTab is required",
            });
        }

        let populateField = "";

        if (activeTab === "scheduled") populateField = "scheduledForUsers";
        else if (activeTab === "completed") populateField = "usersWhoCompleted";
        else if (activeTab === "notCompleted")
            populateField = "usersWhoNotCompleted";
        else if (activeTab === "attempting") populateField = "usersWhoAttempting";
        else {
            return res.status(400).json({
                success: false,
                message: "Invalid activeTab",
            });
        }

        const assessment = await AGHAssessment.findById(id)
            .select(
                `${populateField} name startDateTime endDateTime duration sections.codingProblemsMarkConfig sections.codingProblemsGetOnTest sections.mcqProblemsGetOnTest sections.mcqProblemsMarkConfig sections.sqlProblemsGetOnTest sections.sqlProblemsMarkConfig sections.name timerRunType maxViolationsAllowed`,
            )
            .populate(
                populateField,
                "firstName lastName email department collegeRollNumber year ugOrPg",
            )
            .lean();

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        const users = assessment[populateField] || [];
        let filteredUsers = users
            .filter((user) => userMatchesJuniorAdminDepartmentScope(user, req))
            .filter((user) =>
                userMatchesAssessmentFilters(user, { department, year }),
            );

        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("Students");

        // ✅ TEST DETAILS
        worksheet.addRow(["Assessment Details"]);
        worksheet.addRow(["Test Name", assessment.name]);
        worksheet.addRow([
            "Start Time",
            new Date(assessment.startDateTime).toLocaleString(),
        ]);

        worksheet.addRow([
            "End Time",
            new Date(assessment.endDateTime).toLocaleString(),
        ]);

        worksheet.addRow(["Duration (mins)", assessment.duration || "N/A"]);

        worksheet.addRow(["Timer Run Type", assessment.timerRunType]);

        worksheet.addRow(["Total Students", filteredUsers.length]);
        worksheet.addRow(["Export Type", activeTab]);

        worksheet.addRow([]); // space

        // 🔥 HEADER ROW (MANUAL)
        const baseHeaders = [
            "Name",
            "Email",
            "Roll No",
            "Department",
            "Year",
            "UG/PG",
        ];

        let headerRow1 = [...baseHeaders];
        let headerRow2 = new Array(baseHeaders.length).fill("");

        let resultMap = new Map();

        if (activeTab === "completed") {
            const results = await AGHAssessmentResult.find({
                scheduledAghAssessment: id,
                user: { $in: filteredUsers.map((u) => u._id) },
            })
                .select(
                    "user timeTakenInMs percentage correct wrong unattempted violationsDone sections.obtainedMarks obtainedMarks",
                )
                .sort({ obtainedMarks: -1, timeTakenInMs: 1 })
                .lean();

            const filteredUsersMap = new Map(
                filteredUsers.map((user) => [user._id.toString(), user]),
            );

            results.forEach((r) => {
                resultMap.set(r.user.toString(), r);
            });

            filteredUsers = results
                .map((result) => filteredUsersMap.get(result.user.toString()))
                .filter(Boolean);

            headerRow1.push(
                "Time Taken",
                "Percentage",
                "Correct",
                "Wrong",
                "Unattempted",
                `Violations (${assessment.maxViolationsAllowed})`,
            );
            // ✅ Add section headers
            let totalTestMarks = 0;
            assessment.sections.forEach((section) => {
                const {
                    codingProblemsGetOnTest,
                    sqlProblemsMarkConfig,
                    sqlProblemsGetOnTest,
                    mcqProblemsGetOnTest,
                    mcqProblemsMarkConfig,
                    codingProblemsMarkConfig,
                    name,
                } = section;

                let totalMcqMarks =
                    mcqProblemsGetOnTest.easy * mcqProblemsMarkConfig.easy +
                    mcqProblemsGetOnTest.hard * mcqProblemsMarkConfig.hard +
                    mcqProblemsGetOnTest.medium * mcqProblemsMarkConfig.medium;

                let totalCodingMarks =
                    codingProblemsGetOnTest.easy * codingProblemsMarkConfig.easy +
                    codingProblemsGetOnTest.hard * codingProblemsMarkConfig.hard +
                    codingProblemsGetOnTest.medium * codingProblemsMarkConfig.medium;

                let totalSqlMarks =
                    sqlProblemsGetOnTest.easy * sqlProblemsMarkConfig.easy +
                    sqlProblemsGetOnTest.hard * sqlProblemsMarkConfig.hard +
                    sqlProblemsGetOnTest.medium * sqlProblemsMarkConfig.medium;

                let sectionTotalMarks =
                    totalMcqMarks + totalCodingMarks + totalSqlMarks;

                totalTestMarks += sectionTotalMarks;

                headerRow1.push(`${name} (${sectionTotalMarks}Mark)`);
            });
            headerRow1.push(`Obtained Marks (${totalTestMarks}Mark)`);
        }

        // ✅ ADD HEADER (THIS FIXES YOUR ISSUE)
        worksheet.addRow(headerRow1);
        worksheet.addRow(headerRow2);
        worksheet.lastRow.font = { bold: true };

        // 🔥 DATA ROWS
        filteredUsers.forEach((user) => {
            const row = [
                `${user.firstName || ""} ${user.lastName || ""}`.trim(),
                user.email,
                user.collegeRollNumber || "N/A",
                user.department,
                user.year,
                user.ugOrPg,
            ];

            if (activeTab === "completed") {
                const result = resultMap.get(user._id.toString());

                const { hours, minutes, seconds, milliseconds } = intervalToDuration({
                    start: 0,
                    end: result.timeTakenInMs,
                });

                let timeTakenString = `${hours || 0}h ${minutes || 0}m ${seconds || 0}s ${milliseconds || 0}ms`;

                row.push(
                    timeTakenString || "N/A",
                    result?.percentage || 0,
                    result?.correct || 0,
                    result?.wrong || 0,
                    result?.unattempted || 0,
                    result?.violationsDone || 0,
                );

                result.sections.forEach((section) => {
                    row.push(section?.obtainedMarks || 0);
                });

                row.push(result?.obtainedMarks || 0);
            }

            worksheet.addRow(row);
        });

        worksheet.columns.forEach((column) => {
            let maxLength = 10;

            column.eachCell({ includeEmpty: true }, (cell) => {
                const value = cell.value ? cell.value.toString() : "";
                maxLength = Math.max(maxLength, value.length);
            });

            column.width = maxLength + 2;
        });

        // ✅ RESPONSE
        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );

        res.setHeader(
            "Content-Disposition",
            `attachment; filename=${activeTab}-students.xlsx`,
        );

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("Export Excel Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to export excel",
        });
    }
};

// below controllers are for User

exports.getAssessmentByIdForUser = async (req, res) => {
    try {
        const { id } = req.params;

        let aghAssessment = await AGHAssessment.findById(id)
            .select(
                "-scheduledForUsers -usersWhoNotCompleted -usersWhoCompleted -usersWhoAttempting -sections.codingProblems -sections.sqlProblems -sections.mcqProblems -usersWhoGotReattempt",
            )
            .lean();

        if (!aghAssessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        let totalQuestions = 0,
            totalMarks = 0;

        for (let sec of aghAssessment.sections) {
            const {
                codingProblemsGetOnTest,
                sqlProblemsMarkConfig,
                sqlProblemsGetOnTest,
                mcqProblemsGetOnTest,
                mcqProblemsMarkConfig,
                codingProblemsMarkConfig,
            } = sec;

            let totalMcqQuestions =
                mcqProblemsGetOnTest.easy +
                mcqProblemsGetOnTest.hard +
                mcqProblemsGetOnTest.medium;

            let totalCodingQuestions =
                codingProblemsGetOnTest.easy +
                codingProblemsGetOnTest.hard +
                codingProblemsGetOnTest.medium;

            let totalSqlQuestions =
                sqlProblemsGetOnTest.easy +
                sqlProblemsGetOnTest.hard +
                sqlProblemsGetOnTest.medium;

            let sectionTotalQuestions =
                totalMcqQuestions + totalCodingQuestions + totalSqlQuestions;

            let totalMcqMarks =
                mcqProblemsGetOnTest.easy * mcqProblemsMarkConfig.easy +
                mcqProblemsGetOnTest.hard * mcqProblemsMarkConfig.hard +
                mcqProblemsGetOnTest.medium * mcqProblemsMarkConfig.medium;

            let totalCodingMarks =
                codingProblemsGetOnTest.easy * codingProblemsMarkConfig.easy +
                codingProblemsGetOnTest.hard * codingProblemsMarkConfig.hard +
                codingProblemsGetOnTest.medium * codingProblemsMarkConfig.medium;

            let totalSqlMarks =
                sqlProblemsGetOnTest.easy * sqlProblemsMarkConfig.easy +
                sqlProblemsGetOnTest.hard * sqlProblemsMarkConfig.hard +
                sqlProblemsGetOnTest.medium * sqlProblemsMarkConfig.medium;

            let sectionTotalMarks = totalMcqMarks + totalCodingMarks + totalSqlMarks;

            sec.totalMarks = sectionTotalMarks;

            sec.totalQuestions = sectionTotalQuestions;

            totalQuestions += sectionTotalQuestions;
            totalMarks += sectionTotalMarks;
        }

        res.status(200).json({
            success: true,
            data: { ...aghAssessment, totalQuestions, totalMarks },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Something went wrong",
        });
    }
};

exports.getScheduledAssessments = async (req, res) => {
    try {
        const userId = req.user.id;

        const user = await User.findById(userId).select("collegeName").lean();

        const admin = await Admin.findOne({ collegeName: user.collegeName })
            .select("_id")
            .lean();

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;

        const skip = (page - 1) * limit;

        const now = new Date();

        // find on progress test

        let onProgressAghAssessment;

        if (page === 1) {
            onProgressAghAssessment = await AGHOnProgressAssessment.findOne({
                user: userId,
            });
        }

        const query = {
            endDateTime: { $gte: now },
            admin: admin._id,
            usersWhoNotCompleted: userId,
        };

        let assessments = await AGHAssessment.find(query)
            .sort({ startDateTime: 1 })
            .skip(skip)
            .limit(limit)
            .lean()
            .select(
                "-deparments -year -ugorpg -sections.mcqProblems -sections.codingProblems -sections.sqlProblems -usersWhoCompleted -scheduledForUsers -usersWhoNotCompleted -usersWhoGotReattempt",
            );

        const total = await AGHAssessment.countDocuments(query);

        let isFoundInAssessmentList = false;

        const formatted = assessments.map((assessment) => {
            if (
                onProgressAghAssessment &&
                assessment?._id?.toString() ===
                onProgressAghAssessment?.scheduledAghAssessment?.toString()
            ) {
                isFoundInAssessmentList = true;
            }

            let status = "scheduled";

            if (assessment.startDateTime <= now && assessment.endDateTime >= now) {
                status = "running";
            }

            return {
                ...assessment,
                status,
            };
        });

        if (page === 1 && !isFoundInAssessmentList && onProgressAghAssessment) {
            let onProgress = await AGHAssessment.findById(
                onProgressAghAssessment.scheduledAghAssessment,
            )
                .lean()
                .select(
                    "-deparments -year -ugorpg -sections.mcqProblems -sections.codingProblems -sections.sqlProblems -usersWhoCompleted -scheduledForUsers -usersWhoNotCompleted -usersWhoGotReattempt",
                );

            if (onProgress) {
                formatted.unshift({ ...onProgress, status: "attempting" });
            }
        }

        res.status(200).json({
            success: true,
            data: formatted,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch scheduled assessments",
            error: error.message,
        });
    }
};

exports.getNotAttendedAssessments = async (req, res) => {
    try {
        const userId = req.user.id;

        const user = await User.findById(userId).select("collegeName").lean();

        const admin = await Admin.findOne({ collegeName: user.collegeName })
            .select("_id")
            .lean();

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const now = new Date();

        // find on progress assessment
        const onProgressAssessment = await AGHOnProgressAssessment.findOne({
            user: userId,
        }).select("scheduledAghAssessment");

        const query = {
            endDateTime: { $lt: now },
            admin: admin._id,
            usersWhoNotCompleted: userId,
        };

        // exclude attempting test
        if (onProgressAssessment) {
            query._id = { $ne: onProgressAssessment.scheduledAghAssessment };
        }

        const assessments = await AGHAssessment.find(query)
            .sort({ endDateTime: -1 })
            .skip(skip)
            .limit(limit)
            .lean()
            .select(
                "-deparments -year -ugorpg -sections.mcqProblems -sections.codingProblems -sections.sqlProblems -usersWhoCompleted -scheduledForUsers -usersWhoNotCompleted -usersWhoGotReattempt",
            );

        const total = await AGHAssessment.countDocuments(query);

        const formatted = assessments.map((assessment) => ({
            ...assessment,
            status: "not_attended",
        }));

        res.status(200).json({
            success: true,
            data: formatted,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch not attended assessments",
            error: error.message,
        });
    }
};

exports.getCompletedAssessments = async (req, res) => {
    try {
        const userId = req.user.id;

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        const results = await AGHAssessmentResult.find({ user: userId })
            .populate({
                path: "scheduledAghAssessment",
                select: "name startDateTime endDateTime duration isResultPublished",
            })
            .select("-sections")
            .sort({ completedAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean();

        const total = await AGHAssessmentResult.countDocuments({
            user: userId,
        });

        const formatted = results.map((result) => ({
            _id: result._id,
            scheduledAssessment: result.scheduledAghAssessment?._id,
            name: result.scheduledAghAssessment?.name,
            isResultPublished: result.scheduledAghAssessment?.isResultPublished,
            startDateTime: result.scheduledAghAssessment?.startDateTime,
            endDateTime: result.scheduledAghAssessment?.endDateTime,
            totalMarks: result.totalMarks,
            obtainedMarks: result.obtainedMarks,
            percentage: result.percentage,
            startedAt: result.startedAt,
            completedAt: result.completedAt,
            status: "completed",
        }));

        res.status(200).json({
            success: true,
            data: formatted,
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
                hasNextPage: page * limit < total,
                hasPrevPage: page > 1,
            },
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch completed assessments",
            error: error.message,
        });
    }
};

exports.getAGHAssessmentResultById = async (req, res) => {
    try {
        const { resultId } = req.params;
        const userId = req.user.id;

        const result = await AGHAssessmentResult.findOne({
            _id: resultId,
            user: userId,
        })
            .populate(
                "scheduledAghAssessment",
                "name startDateTime endDateTime duration isResultPublished",
            )
            .lean();

        if (!result || !result?.scheduledAghAssessment?.isResultPublished) {
            return res.status(404).json({
                success: false,
                message: "Result not found",
            });
        }

        res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to fetch result",
            error: error.message,
        });
    }
};

exports.startAGHAssessment = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();
        const { assessmentId } = req.body;
        const userId = req.user.id;

        const user = await User.findById(userId)
            .select("testRemaining collegeName")
            .populate("testRemaining")
            .session(session);

        const currentlyRunningAghAssessment = await AGHOnProgressAssessment.exists({
            user: userId,
        }).session(session);

        const getRunningTestType = (testRemaining) => {
            if (!testRemaining) return null;

            const testTypeMap = [
                ["AptitudeTestsRemaining", "Aptitude Test"],
                ["AptitudeTestsElearningRemaining", "Aptitude E-learning Test"],
                ["technicalTestsRemaining", "Technical Test"],
                ["technicalTestsElearningRemaining", "Technical E-learning Test"],
                ["lsrwTestRemaining", "LSRW Test"],
                ["CollegeTestsRemainingRemaining", "College Aptitude Test"],
                ["CollegeTechnicalTestRemaining", "College Technical Test"],
                ["CompanyTestRemaining", "Company Specific Test"],
                ["LabTestRemaining", "Lab Test"],
                ["assignmentRemaining", "Assignment"],
                ["mockInterviewScheduledToStudents", "Mock Interview"],
            ];

            const matchedType = testTypeMap.find(([field]) => testRemaining?.[field]);

            if (matchedType) {
                return matchedType[1];
            }

            if (testRemaining?.subType) {
                return testRemaining.subType;
            }

            return "Test";
        };

        if (user?.testRemaining || currentlyRunningAghAssessment) {
            const runningTestType = currentlyRunningAghAssessment
                ? "AGH Assessment"
                : getRunningTestType(user?.testRemaining);

            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: `${runningTestType} is going on kindly complete that`,
                runningTestType,
            });
        }

        const assessment = await AGHAssessment.findById(assessmentId)
            .populate("sections.codingProblems")
            .populate("sections.mcqProblems")
            .populate("sections.sqlProblems")
            .session(session)
            .lean();

        if (!assessment) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        // check if assessment already submitted
        if (
            assessment.usersWhoCompleted.find(
                (x) => x.toString() === userId.toString(),
            )
        ) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Assessment already submitted",
            });
        }

        const now = new Date();

        if (now < assessment.startDateTime) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Assessment has not started yet ⏳",
            });
        }

        if (now > assessment.endDateTime) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Assessment has already ended ❌",
            });
        }

        const admin = await Admin.findOne({
            collegeName: user?.collegeName,
        })
            .select("languages")
            .session(session);

        let defaultCodingLanguage = "cpp";

        if (Array.isArray(admin?.languages) && admin.languages.length > 0) {
            defaultCodingLanguage = admin.languages[0];
        }

        let serializeSections = [];

        for (let x of assessment.sections) {
            let tempObject = {
                name: x.name,
                sectionDuration: x.sectionDuration || null,
                questions: [],
            };

            const {
                easyQuestions: easyMcqs,
                mediumQuestions: mediumMcqs,
                hardQuestions: hardMcqs,
            } = seperateQuestionsBasedOnLevel(x.mcqProblems);

            let mcqQuestionConfig = {
                totalEasyQuestions: x.mcqProblemsGetOnTest.easy,
                totalMediumQuestions: x.mcqProblemsGetOnTest.medium,
                totalHardQuestions: x.mcqProblemsGetOnTest.hard,
            };

            const mcqQuestions = getRandomQuestions(
                easyMcqs,
                mediumMcqs,
                hardMcqs,
                mcqQuestionConfig,
            );

            let compatibleForOnProgressAssessment = mcqQuestions.map((mcq) => {
                let markContained;

                if (mcq.questionLevel === "Easy") {
                    markContained = x.mcqProblemsMarkConfig.easy;
                } else if (mcq.questionLevel === "Medium") {
                    markContained = x.mcqProblemsMarkConfig.medium;
                } else {
                    markContained = x.mcqProblemsMarkConfig.hard;
                }
                return {
                    type: "mcq",
                    mcqProblem: { ...mcq, containMark: markContained },
                };
            });

            tempObject.questions.push(...compatibleForOnProgressAssessment);

            const {
                easyQuestions: easyCodingProblems,
                mediumQuestions: mediumCodingProblems,
                hardQuestions: hardCodingProblems,
            } = seperateQuestionsBasedOnLevel(x.codingProblems);

            let codingProblemConfig = {
                totalEasyQuestions: x.codingProblemsGetOnTest.easy,
                totalMediumQuestions: x.codingProblemsGetOnTest.medium,
                totalHardQuestions: x.codingProblemsGetOnTest.hard,
            };

            const codingProblems = getRandomQuestions(
                easyCodingProblems,
                mediumCodingProblems,
                hardCodingProblems,
                codingProblemConfig,
            );

            for (let cp of codingProblems) {
                let codes = await Code.find({ codingProblem: cp._id }).session(session);
                let visibleTestCase = await CodingProblemTestcases.findOne({
                    codingProblem: cp._id,
                    visibleToUser: true,
                }).session(session);

                if (visibleTestCase) {
                    cp.testcase = {
                        input: visibleTestCase.input,
                        output: visibleTestCase.output,
                    };
                }

                for (let y of codes) {
                    let language = y.language === "C++" ? "Cpp" : y.language;
                    cp["basicCode" + language] = y.code;
                }

                let markContained;

                if (cp.difficulty === "Easy") {
                    markContained = x.codingProblemsMarkConfig.easy;
                } else if (cp.difficulty === "Medium") {
                    markContained = x.codingProblemsMarkConfig.medium;
                } else {
                    markContained = x.codingProblemsMarkConfig.hard;
                }
                cp.containMark = markContained;
                cp.selectedLanguage = defaultCodingLanguage;
                cp.questionLevel = cp.difficulty;
            }

            let compatibleCPForOnProgressAssessment = codingProblems.map((cp) => ({
                type: "coding",
                codingProblem: cp,
            }));

            tempObject.questions.push(...compatibleCPForOnProgressAssessment);

            serializeSections.push(tempObject);
        }

        await AGHAssessment.findByIdAndUpdate(
            assessmentId,
            {
                $pull: {
                    usersWhoNotCompleted: userId,
                },
                $addToSet: {
                    usersWhoAttempting: userId,
                },
            },
            { session },
        );

        const [onProgressAghAssessment] = await AGHOnProgressAssessment.create(
            [
                {
                    name: assessment.name,
                    duration: assessment.duration,
                    user: userId,
                    timerRunType: assessment.timerRunType,
                    scheduledAghAssessment: assessment._id,
                    sections: serializeSections,
                    maxViolationsAllowed: assessment.maxViolationsAllowed,
                    totalSections: serializeSections.length,
                    completedSections: 0,
                },
            ],
            { session },
        );

        await session.commitTransaction();
        session.endSession();

        const remainingTime =
            assessment.timerRunType === "Section"
                ? serializeSections[0]?.sectionDuration * 60
                : assessment.duration * 60;

        const assessmentData = onProgressAghAssessment.toObject();

        if (assessment.timerRunType === "Section") {
            const firstIncompleteSection = assessmentData.sections.find(
                (section) => !section.isCompleted,
            );

            assessmentData.sections = firstIncompleteSection
                ? [firstIncompleteSection]
                : [];
        }


        return res.status(200).json({
            success: true,
            message: "Assessment can be started 🚀",
            data: {
                ...assessmentData,
                remainingTime,
            },
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.error("THE ERROR", error);

        return res.status(500).json({
            success: false,
            message: "Error starting assessment",
        });
    }
};

exports.fetchOnProgressAGHAssessment = async (req, res) => {
    try {
        const userId = req.user.id;

        const onProgressAssessment = await AGHOnProgressAssessment.findOne({
            user: userId,
        }).lean();

        if (!onProgressAssessment) {
            return res.status(204).json({
                message: "On Progress Assessment Not found",
            });
        }

        let remainingSeconds;

        if (onProgressAssessment.timerRunType === "Section") {
            // ← section wise: calculate based on sectionDuration and sectionStartedAt
            const currentSectionIndex = onProgressAssessment.currentSectionIndex;
            const currentSection = onProgressAssessment.sections[currentSectionIndex];
            const sectionDurationSeconds = currentSection.sectionDuration * 60;

            const sectionStartedAt = new Date(onProgressAssessment.sectionStartedAt);
            const serverTime = new Date();
            const elapsedSeconds = differenceInSeconds(serverTime, sectionStartedAt);

            remainingSeconds = Math.max(sectionDurationSeconds - elapsedSeconds, 0);
        } else {
            // ← assessment wise: calculate based on total duration and testStartedAt
            const durationSeconds = onProgressAssessment.duration * 60;
            const startedAt = new Date(onProgressAssessment.testStartedAt);
            const serverTime = new Date();

            if (isNaN(startedAt.getTime())) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid testStartedAt date",
                });
            }

            const elapsedSeconds = differenceInSeconds(serverTime, startedAt);
            remainingSeconds = Math.max(durationSeconds - elapsedSeconds, 0);
        }

        return res.status(200).json({
            success: true,
            message: "On Progress Test",
            data: {
                ...onProgressAssessment,
                remainingTime: remainingSeconds,
            },
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Failed to fetch on progress assessment",
            error: err.message,
        });
    }
};

exports.autoSaveAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { sections, active, tabSwitchCount } = req.body;

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                sections,
                currentlyActiveQuestion: {
                    sectionIndex: active.sectionIndex,
                    questionIndex: active.questionIndex,
                },
                tabSwitchCount,
            },
            { new: true },
        );

        return res.json({
            success: true,
            message: "Progress autosaved",
        });
    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Autosave failed",
        });
    }
};

exports.autosaveProgressOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { mcqAnswers = [], codingCode = [] } = req.body;

        if (!mcqAnswers.length && !codingCode.length) {
            return res
                .status(200)
                .json({ success: true, message: "Nothing to save" });
        }

        const languageFieldMap = {
            cpp: "basicCodeCpp",
            c: "basicCodeC",
            python: "basicCodePython",
            java: "basicCodeJava",
        };

        const now = Date.now();

        // ── MCQ Answers → Redis ──────────────────────────────────────────────────
        if (mcqAnswers.length) {
            const mcqUpdates = {};
            for (const { sectionIndex, questionIndex, answer } of mcqAnswers) {
                mcqUpdates[
                    `sections.${sectionIndex}.questions.${questionIndex}.mcqProblem.userAnswer`
                ] = answer;
            }
            await AGHOnProgressAssessment.findByIdAndUpdate(attemptId, {
                $set: mcqUpdates,
            });
        }

        // ── Coding Code → Redis ──────────────────────────────────────────────────
        if (codingCode.length) {
            const codeUpdates = {};
            for (const {
                sectionIndex,
                questionIndex,
                language,
                code,
            } of codingCode) {
                const field = languageFieldMap[language];
                if (!field) continue;
                codeUpdates[
                    `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.${field}`
                ] = code;
                codeUpdates[
                    `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.selectedLanguage`
                ] = language;

                await AGHOnProgressAssessment.findByIdAndUpdate(attemptId, {
                    $set: codeUpdates,
                });
            }
        }

        return res
            .status(200)
            .json({ success: true, message: "Progress autosaved" });
    } catch (error) {
        console.error(error);
        return res
            .status(500)
            .json({ success: false, message: "Error while autosaving progress" });
    }
};

exports.updateSelectedLanguageOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { sectionIndex, questionIndex, language } = req.body;

        const languagePath = `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.selectedLanguage`;

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                $set: {
                    [languagePath]: language,
                },
            },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Language updated successfully",
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Error updating language",
        });
    }
};

exports.saveCompilationResultOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;

        const { sectionIndex, questionIndex, compilationResult } = req.body;

        const compilationPath = `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.compilationResult`;

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                $set: {
                    [compilationPath]: compilationResult,
                },
            },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Compilation result saved",
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Error saving compilation result",
        });
    }
};

exports.saveSubmissionResultOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;

        const { sectionIndex, questionIndex, submissionResult } = req.body;

        const submissionPath = `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.submissionResult`;

        const submittedPath = `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.submitted`;

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                $set: {
                    [submissionPath]: submissionResult,
                    [submittedPath]: submissionResult?.status?.id === 3,
                },
            },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Submission result saved",
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Error saving submission result",
        });
    }
};

exports.toggleMarkAsPreviewOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { sectionIndex, questionIndex, type, markedAsPreview } = req.body;

        let updatePath;

        if (type === "mcq") {
            updatePath = `sections.${sectionIndex}.questions.${questionIndex}.mcqProblem.markedAsPreview`;
        }

        if (type === "coding") {
            updatePath = `sections.${sectionIndex}.questions.${questionIndex}.codingProblem.markedAsPreview`;
        }

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                $set: {
                    [updatePath]: markedAsPreview,
                },
            },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Mark for review updated successfully",
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Error toggling mark for review",
        });
    }
};

exports.trackViolationOfAghAssessment = async (req, res) => {
    try {
        const userId = req.user.id;
        const { attemptId } = req.params;

        const updated = await AGHOnProgressAssessment.findOneAndUpdate(
            { user: userId, _id: attemptId },
            { $inc: { violationsDone: 1 } },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found or update failed",
            });
        }

        return res.json({
            success: true,
            violationsDone: updated.violationsDone,
            maxViolationsAllowed: updated.maxViolationsAllowed,
        });
    } catch (err) {
        res.status(500).json({
            success: false,
            message: err.message,
        });
    }
};

exports.updateActiveQuestionOfAghAssessment = async (req, res) => {
    try {
        const { attemptId } = req.params;
        const { sectionIndex, questionIndex } = req.body;

        const updated = await AGHOnProgressAssessment.findByIdAndUpdate(
            attemptId,
            {
                $set: {
                    "currentlyActiveQuestion.sectionIndex": sectionIndex,
                    "currentlyActiveQuestion.questionIndex": questionIndex,
                },
            },
            { new: true },
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Assessment attempt not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Active question updated successfully",
        });
    } catch (error) {
        console.error(error);

        return res.status(500).json({
            success: false,
            message: "Error updating active question",
        });
    }
};

exports.submitAGHAssessment = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const completedAt = new Date();
        const userId = req.user.id;
        const { assessmentId } = req.body;

        const user = await User.findById(userId)
            .select("firstName lastName collegeRollNumber collegeName")
            .session(session);

        const onProgress = await AGHOnProgressAssessment.findOne({
            user: userId,
            _id: assessmentId,
        })
            .session(session)
            .lean();

        if (!onProgress) {
            const existingResult = await AGHAssessmentResult.findOne({
                user: userId,
            })
                .sort({ completedAt: -1 })
                .limit(1)
                .session(session);

            if (existingResult) {
                await session.commitTransaction();
                session.endSession();
                return res.status(200).json({
                    success: true,
                    message: "Already submitted successfully",
                    idempotent: true,
                });
            }
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "No running assessment found",
            });
        }

        const resultExist = await AGHAssessmentResult.findOne({
            scheduledAghAssessment: onProgress.scheduledAghAssessment,
            user: userId,
        }).session(session);

        if (resultExist) {
            await session.commitTransaction();
            session.endSession();
            return res.status(200).json({
                success: true,
                message: "Already submitted successfully",
            });
        }

        let totalMarks = 0;
        let obtainedMarks = 0;
        let correct = 0;
        let wrong = 0;
        let unattempted = 0;

        const sectionsResult = [];

        for (const section of onProgress.sections) {
            let sectionTotal = 0;
            let sectionObtained = 0;

            const questionResults = [];

            const mcqIds = section.questions
                .filter((ques) => ques.type === "mcq")
                .map((qs) => qs.mcqProblem._id);

            // 1️⃣ fetch correct answers
            const questions = await MCQQuestion.find({
                _id: { $in: mcqIds },
            })
                .select("_id correctAnswer")
                .session(session)
                .lean();

            // 2️⃣ create map here
            const answerMap = new Map();
            questions.forEach((q) => {
                answerMap.set(q._id.toString(), q.correctAnswer);
            });

            for (const q of section.questions) {
                if (q.type === "mcq") {
                    const mcq = { ...q.mcqProblem };

                    sectionTotal += mcq.containMark;
                    totalMarks += mcq.containMark;

                    let obtained = 0;

                    const correctAnswer = answerMap.get(mcq._id.toString());

                    if (!mcq.userAnswer) {
                        unattempted++;
                    } else if (mcq.userAnswer === correctAnswer) {
                        obtained = mcq.containMark;
                        correct++;
                    } else {
                        wrong++;
                    }
                    mcq.correctAnswer = correctAnswer;
                    mcq.obtainedMark = obtained;

                    sectionObtained += obtained;
                    obtainedMarks += obtained;

                    questionResults.push({
                        questionType: "mcq",
                        mcqProblem: mcq,
                    });
                }

                if (q.type === "coding") {
                    const coding = { ...q.codingProblem };

                    sectionTotal += coding.containMark;
                    totalMarks += coding.containMark;

                    let obtained = 0;

                    if (coding.submitted === true) {
                        obtained = coding.containMark;
                        correct++;
                    } else {
                        wrong++;
                    }

                    coding.obtainedMark = obtained;

                    sectionObtained += obtained;
                    obtainedMarks += obtained;

                    questionResults.push({
                        questionType: "coding",
                        codingProblem: coding,
                    });
                }
            }

            sectionsResult.push({
                sectionName: section.name,
                totalMarks: sectionTotal,
                obtainedMarks: sectionObtained,
                questions: questionResults,
            });
        }

        const percentage = totalMarks
            ? Number(((obtainedMarks / totalMarks) * 100).toFixed(2))
            : 0;

        const timeTakenInMs = differenceInMilliseconds(
            completedAt,
            onProgress.testStartedAt,
        );

        let username = `${user.firstName} ${user.lastName || ""}`.trim();

        await AGHAssessmentResult.create(
            [
                {
                    scheduledAghAssessment: onProgress.scheduledAghAssessment,
                    user: userId,

                    username: username,
                    collegeRollNumber: user.collegeRollNumber,

                    startedAt: onProgress.testStartedAt,
                    completedAt,
                    timeTakenInMs: timeTakenInMs,

                    totalMarks,
                    obtainedMarks,
                    percentage,

                    correct,
                    wrong,
                    unattempted,
                    violationsDone: onProgress.violationsDone,

                    sections: sectionsResult,
                },
            ],
            { session },
        );

        await AGHAssessment.findByIdAndUpdate(
            onProgress.scheduledAghAssessment,
            {
                $pull: {
                    usersWhoAttempting: userId,
                },
                $addToSet: {
                    usersWhoCompleted: userId,
                },
            },
            { session },
        );

        await AGHOnProgressAssessment.deleteOne(
            {
                _id: onProgress._id,
            },
            { session },
        );

        // need to handle with session
        await incrementAghAssessmentDailyProgress(userId, user?.collegeName);

        await session.commitTransaction();
        session.endSession();

        return res.status(200).json({
            success: true,
            message: "Assessment submitted successfully",
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();

        if (error.code === 11000) {
            return res.status(200).json({
                success: true,
                message: "Already submitted successfully",
                idempotent: true,
            });
        }
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Error submitting assessment",
        });
    }
};

exports.submitSection = async (req, res) => {
    try {
        const { assessmentId } = req.body;
        const userId = req.user.id;

        // ✅ STEP 1: Fetch the document (same as before)
        const onProgressAssessment = await AGHOnProgressAssessment.findOne({
            _id: assessmentId,
            user: userId,
        });

        if (!onProgressAssessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        if (onProgressAssessment.timerRunType !== "Section") {
            return res.status(400).json({
                success: false,
                message: "This assessment is not section wise",
            });
        }

        const { currentSectionIndex, sections, totalSections } =
            onProgressAssessment;

        if (currentSectionIndex >= sections.length) {
            return res.status(400).json({
                success: false,
                message: "No active section found",
            });
        }

        // ✅ STEP 2: Idempotency check (retry safety)
        if (onProgressAssessment.sections[currentSectionIndex].isCompleted) {
            const isLastSection =
                onProgressAssessment.completedSections >= totalSections;
            const nextSection = isLastSection
                ? null
                : sections[currentSectionIndex + 1];

            return res.status(200).json({
                success: true,
                data: {
                    isLastSection,
                    nextSection: nextSection
                        ? nextSection.toObject
                            ? nextSection.toObject()
                            : nextSection
                        : null,
                    remainingTime: nextSection ? nextSection.sectionDuration * 60 : 0,
                    completedSections: onProgressAssessment.completedSections,
                    currentSectionIndex: onProgressAssessment.currentSectionIndex,
                    sectionStartedAt: onProgressAssessment.sectionStartedAt,
                    sectionMarks: onProgressAssessment.sectionMarks,
                    idempotent: true,
                },
            });
        }

        // ✅ STEP 3: Calculate section marks
        const currentSection = sections[currentSectionIndex];
        let sectionTotal = 0;
        let sectionObtained = 0;

        const mcqIds = currentSection.questions
            .filter((q) => q.type === "mcq")
            .map((q) => q.mcqProblem._id);

        const mcqQuestions = await MCQQuestion.find({ _id: { $in: mcqIds } })
            .select("_id correctAnswer")
            .lean();

        const answerMap = new Map();
        mcqQuestions.forEach((q) => {
            answerMap.set(q._id.toString(), q.correctAnswer);
        });

        for (const q of currentSection.questions) {
            if (q.type === "mcq") {
                const mcq = q.mcqProblem;
                sectionTotal += mcq.containMark;
                const correctAnswer = answerMap.get(mcq._id.toString());
                if (mcq.userAnswer && mcq.userAnswer === correctAnswer) {
                    sectionObtained += mcq.containMark;
                }
            }

            if (q.type === "coding") {
                const coding = q.codingProblem;
                sectionTotal += coding.containMark;
                if (coding.submitted === true) {
                    sectionObtained += coding.containMark;
                }
            }
        }

        // ✅ STEP 4: Prepare values for atomic update
        const nextSectionIndex = currentSectionIndex + 1;
        const newCompletedSections = onProgressAssessment.completedSections + 1;
        const isLastSection = newCompletedSections >= totalSections;
        const now = new Date();

        // ✅ STEP 5: Atomic update (prevents race conditions)
        const updated = await AGHOnProgressAssessment.findOneAndUpdate(
            {
                _id: assessmentId,
                user: userId,
                // Only update if this section is NOT already completed
                [`sections.${currentSectionIndex}.isCompleted`]: { $ne: true },
            },
            {
                $set: {
                    [`sections.${currentSectionIndex}.isCompleted`]: true,
                    ...(isLastSection
                        ? {}
                        : {
                            currentSectionIndex: nextSectionIndex,
                            sectionStartedAt: now,
                            "currentlyActiveQuestion.sectionIndex": nextSectionIndex,
                            "currentlyActiveQuestion.questionIndex": 0,
                        }),
                },
                $inc: { completedSections: 1 },
                $push: {
                    sectionMarks: {
                        sectionName: currentSection.name,
                        sectionIndex: currentSectionIndex,
                        totalMarks: sectionTotal,
                        obtainedMarks: sectionObtained,
                    },
                },
            },
            { new: true },
        );

        // ✅ STEP 6: Handle race condition — another request already completed this section
        if (!updated) {
            const refetched = await AGHOnProgressAssessment.findOne({
                _id: assessmentId,
                user: userId,
            });

            return res.status(200).json({
                success: true,
                data: {
                    isLastSection: refetched.completedSections >= totalSections,
                    nextSection: sections[refetched.currentSectionIndex] || null,
                    remainingTime:
                        sections[refetched.currentSectionIndex]?.sectionDuration * 60 || 0,
                    completedSections: refetched.completedSections,
                    currentSectionIndex: refetched.currentSectionIndex,
                    sectionStartedAt: refetched.sectionStartedAt,
                    sectionMarks: refetched.sectionMarks,
                    idempotent: true,
                },
            });
        }

        // ✅ STEP 7: Return response based on last/not-last
        if (isLastSection) {
            return res.status(200).json({
                success: true,
                data: {
                    isLastSection: true,
                    nextSection: null,
                    completedSections: newCompletedSections,
                    currentSectionIndex: nextSectionIndex,
                    sectionMarks: updated.sectionMarks,
                },
            });
        }

        const nextSection = sections[nextSectionIndex];
        if (!nextSection) {
            return res.status(400).json({
                success: false,
                message: "Next section not found",
            });
        }

        return res.status(200).json({
            success: true,
            data: {
                isLastSection: false,
                nextSection: nextSection.toObject
                    ? nextSection.toObject()
                    : nextSection,
                remainingTime: nextSection.sectionDuration * 60,
                completedSections: newCompletedSections,
                currentSectionIndex: nextSectionIndex,
                sectionStartedAt: now,
                sectionMarks: updated.sectionMarks,
            },
        });
    } catch (error) {
        console.error(error);
        return res.status(500).json({
            success: false,
            message: "Error while submitting section",
        });
    }
};

// ─── Shared validation helper ─────────────────────────────────────────────────

const validateAssessmentInput = (a, label) => {
    if (!a.name || !a.duration) {
        return `${label}: name and duration are required`;
    }

    if (!Array.isArray(a.scheduledForUsers) || a.scheduledForUsers.length === 0) {
        return `${label}: at least one user must be selected`;
    }

    if (!a.startDateTime || !a.endDateTime) {
        return `${label}: start date and end date are required`;
    }

    if (new Date(a.startDateTime) >= new Date(a.endDateTime)) {
        return `${label}: start time must be before end time`;
    }

    if (!Array.isArray(a.sections) || a.sections.length === 0) {
        return `${label}: at least one section is required`;
    }

    for (const section of a.sections) {
        if (!section.name) {
            return `${label}: section name is required`;
        }

        if (
            a.isSectionWise === "yes" &&
            (!section.sectionDuration || section.sectionDuration < 1)
        ) {
            return `${label}: section duration required for section "${section.name}"`;
        }

        const codingTotal =
            (section.codingProblemsGetOnTest?.easy || 0) +
            (section.codingProblemsGetOnTest?.medium || 0) +
            (section.codingProblemsGetOnTest?.hard || 0);

        if (codingTotal > (section.codingProblems?.length || 0)) {
            return `${label}: coding questions config exceeds selected questions in section "${section.name}"`;
        }

        const mcqTotal =
            (section.mcqProblemsGetOnTest?.easy || 0) +
            (section.mcqProblemsGetOnTest?.medium || 0) +
            (section.mcqProblemsGetOnTest?.hard || 0);

        const availableMcqTotal =
            (section.mcqProblems?.length || 0) +
            (section.newMcqProblems?.length || 0);
        if (mcqTotal > availableMcqTotal) {
            return `${label}: MCQ questions config exceeds selected questions in section "${section.name}"`;
        }

        const sqlTotal =
            (section.sqlProblemsGetOnTest?.easy || 0) +
            (section.sqlProblemsGetOnTest?.medium || 0) +
            (section.sqlProblemsGetOnTest?.hard || 0);

        if (sqlTotal > (section.sqlProblems?.length || 0)) {
            return `${label}: SQL questions config exceeds selected questions in section "${section.name}"`;
        }
    }

    return null;
};

exports.createGroupOfAGHAssessments = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const requestBody = parseAssessmentRequestBody(req);
        const {
            groupName,
            newAssessments: rawNewAssessments = [],
            existingAssessmentIds = [],
        } = requestBody;

        if (!groupName || !groupName.trim()) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Group name is required",
            });
        }

        const hasNew =
            Array.isArray(rawNewAssessments) && rawNewAssessments.length > 0;
        const hasExisting =
            Array.isArray(existingAssessmentIds) && existingAssessmentIds.length > 0;

        if (!hasNew && !hasExisting) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message:
                    "Provide at least one assessment to create or an existing assessment id to link",
            });
        }

        if (hasNew) {
            for (let i = 0; i < rawNewAssessments.length; i++) {
                const err = validateAssessmentInput(
                    rawNewAssessments[i],
                    `Assessment ${i + 1}`,
                );
                if (err) {
                    await session.abortTransaction();
                    session.endSession();
                    return res.status(400).json({ success: false, message: err });
                }
            }
        }

        if (hasExisting) {
            const invalidId = existingAssessmentIds.find(
                (id) => !mongoose.Types.ObjectId.isValid(id),
            );
            if (invalidId) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `Invalid assessment id: ${invalidId}`,
                });
            }

            const foundCount = await AGHAssessment.countDocuments({
                _id: { $in: existingAssessmentIds },
                admin: req.user.id,
            });
            if (foundCount !== existingAssessmentIds.length) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message:
                        "One or more assessment ids are invalid or do not belong to you",
                });
            }
        }

        const newAssessments = hasNew
            ? await attachGroupInlineMcqImageUrls(rawNewAssessments, req.files || {})
            : [];

        const admin = await Admin.findById(req.user.id)
            .select("totalTabSwitches")
            .session(session);

        const [group] = await GroupedAGHAssessment.create(
            [{ name: groupName.trim(), admin: req.user.id }],
            { session },
        );

        const createdAssessments = [];

        if (hasNew) {
            for (const assessment of newAssessments) {
                const sectionsWithMcqs = await createInlineMcqQuestions(
                    assessment.sections || [],
                    req.user.id,
                    session,
                );

                const timerRunType =
                    assessment.isSectionWise === "yes" ? "Section" : "Assessment";

                const assessmentObject = {
                    ...assessment,
                    sections: sectionsWithMcqs,
                    timerRunType,
                    usersWhoNotCompleted: assessment.scheduledForUsers,
                    admin: req.user.id,
                    createdBy: getAghCreatedByRole(req?.user?.accountType),
                    groupId: group._id,
                };

                if (admin?.totalTabSwitches > 0) {
                    assessmentObject.maxViolationsAllowed = admin.totalTabSwitches;
                }

                const [created] = await AGHAssessment.create([assessmentObject], {
                    session,
                });
                createdAssessments.push(created);
            }
        }

        if (hasExisting) {
            await AGHAssessment.updateMany(
                { _id: { $in: existingAssessmentIds }, admin: req.user.id },
                { $set: { groupId: group._id } },
                { session },
            );
        }

        group.aghAssessments = [
            ...createdAssessments.map((a) => a._id),
            ...existingAssessmentIds,
        ];
        await group.save({ session });

        await session.commitTransaction();
        session.endSession();

        return res.status(201).json({
            success: true,
            message: "Group assessment created successfully",
            data: {
                group,
                createdAssessments,
                linkedAssessmentIds: existingAssessmentIds,
            },
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.error("createGroupOfAGHAssessments error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Error creating group assessment",
        });
    }
};

exports.getGroupOfAGHAssessments = async (req, res) => {
    try {
        const { groupId } = req.params;
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const search = normalizeFilterValue(req.query.search).toLowerCase();
        const assessmentType = normalizeFilterValue(req.query.assessmentType);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        })
            .populate({
                path: "aghAssessments",
                select:
                    "name assessmentType duration startDateTime endDateTime scheduledForUsers usersWhoCompleted usersWhoNotCompleted usersWhoAttempting isResultPublished timerRunType groupId sections maxViolationsAllowed",
                populate: [
                    {
                        path: "scheduledForUsers",
                        select:
                            "firstName lastName email collegeRollNumber year ugOrPg department",
                    },
                    {
                        path: "usersWhoCompleted",
                        select:
                            "firstName lastName email collegeRollNumber year ugOrPg department",
                    },
                    {
                        path: "usersWhoNotCompleted",
                        select:
                            "firstName lastName email collegeRollNumber year ugOrPg department",
                    },
                    {
                        path: "usersWhoAttempting",
                        select:
                            "firstName lastName email collegeRollNumber year ugOrPg department",
                    },
                ],
            })
            .lean();

        if (!group) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        let tests = Array.isArray(group.aghAssessments) ? group.aghAssessments : [];

        if (assessmentType) {
            tests = tests.filter((test) => test.assessmentType === assessmentType);
        }

        tests = tests.sort(
            (a, b) => new Date(a.startDateTime) - new Date(b.startDateTime),
        );

        const userMatchesSearch = (user) => {
            if (!search) return true;

            const haystack = [
                user?.firstName,
                user?.lastName,
                user?.email,
                user?.collegeRollNumber,
                [user?.firstName, user?.lastName].filter(Boolean).join(" "),
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return haystack.includes(search);
        };

        const filterUserList = (users = []) =>
            applyJuniorAdminDepartmentScopeToUsers(users, req).filter(
                (user) =>
                    userMatchesAssessmentFilters(user, { department, year }) &&
                    userMatchesSearch(user),
            );

        const mergeUsersWithAssessments = (bucketKey) => {
            const userMap = new Map();

            for (const test of tests) {
                const users = filterUserList(test[bucketKey] || []);

                for (const user of users) {
                    const userId = user._id.toString();

                    if (!userMap.has(userId)) {
                        userMap.set(userId, {
                            ...user,
                            assessments: [],
                        });
                    }

                    const existingUser = userMap.get(userId);

                    if (
                        !existingUser.assessments.some(
                            (assessment) => assessment._id.toString() === test._id.toString(),
                        )
                    ) {
                        existingUser.assessments.push({
                            _id: test._id,
                            name: test.name,
                            assessmentType: test.assessmentType,
                            startDateTime: test.startDateTime,
                            endDateTime: test.endDateTime,
                        });
                    }
                }
            }

            return Array.from(userMap.values()).sort((a, b) => {
                const aName = `${a.firstName || ""} ${a.lastName || ""}`.trim();
                const bName = `${b.firstName || ""} ${b.lastName || ""}`.trim();
                return aName.localeCompare(bName);
            });
        };

        const testsWithCounts = tests.map((test) => ({
            ...test,
            scheduledCount: filterUserList(test.scheduledForUsers || []).length,
            completedCount: filterUserList(test.usersWhoCompleted || []).length,
            notCompletedCount: filterUserList(test.usersWhoNotCompleted || []).length,
            attemptingCount: filterUserList(test.usersWhoAttempting || []).length,
        }));

        const aggregatedScheduledUsers =
            mergeUsersWithAssessments("scheduledForUsers");
        const aggregatedCompletedUsers =
            mergeUsersWithAssessments("usersWhoCompleted");
        const aggregatedNotCompletedUsers = mergeUsersWithAssessments(
            "usersWhoNotCompleted",
        );
        const aggregatedAttemptingUsers =
            mergeUsersWithAssessments("usersWhoAttempting");

        const filterOptions = getAssessmentUserFilterOptions({
            scheduledForUsers: tests.flatMap((test) => test.scheduledForUsers || []),
            usersWhoNotCompleted: tests.flatMap(
                (test) => test.usersWhoNotCompleted || [],
            ),
            usersWhoCompleted: tests.flatMap((test) => test.usersWhoCompleted || []),
            usersWhoAttempting: tests.flatMap(
                (test) => test.usersWhoAttempting || [],
            ),
        });

        return res.status(200).json({
            success: true,
            data: {
                _id: group._id,
                name: group.name,
                type: "group",
                tests: testsWithCounts,
                assessmentTypes: Array.from(
                    new Set(tests.map((test) => test.assessmentType).filter(Boolean)),
                ),
                startDateTime: tests[0]?.startDateTime || null,
                endDateTime: tests[tests.length - 1]?.endDateTime || null,
                scheduledForUsers: aggregatedScheduledUsers,
                usersWhoCompleted: aggregatedCompletedUsers,
                usersWhoNotCompleted: aggregatedNotCompletedUsers,
                usersWhoAttempting: aggregatedAttemptingUsers,
                filterOptions: {
                    ...filterOptions,
                    assessmentTypes: Array.from(
                        new Set(tests.map((test) => test.assessmentType).filter(Boolean)),
                    ),
                },
            },
        });
    } catch (error) {
        console.error("getGroupOfAGHAssessments error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Error fetching group assessment",
        });
    }
};

exports.getGroupAssessmentStats = async (req, res) => {
    try {
        const { groupId } = req.params;
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid group id" });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        })
            .populate({
                path: "aghAssessments",
                select:
                    "assessmentType maxViolationsAllowed scheduledForUsers usersWhoCompleted usersWhoNotCompleted usersWhoAttempting",
                populate: [
                    { path: "scheduledForUsers", select: "department year" },
                    { path: "usersWhoCompleted", select: "department year" },
                    { path: "usersWhoNotCompleted", select: "department year" },
                    { path: "usersWhoAttempting", select: "department year" },
                ],
            })
            .lean();

        if (!group) {
            return res
                .status(404)
                .json({ success: false, message: "Group not found" });
        }

        const allTests = Array.isArray(group.aghAssessments)
            ? group.aghAssessments
            : [];

        let tests = allTests;
        if (assessmentType) {
            tests = tests.filter((t) => t.assessmentType === assessmentType);
        }

        const filterUserList = (users = []) =>
            (Array.isArray(users) ? users : []).filter((user) =>
                userMatchesAssessmentFilters(user, { department, year }),
            );

        const getUniqueUserIds = (bucketKey) => {
            const seen = new Set();
            for (const test of tests) {
                for (const user of filterUserList(test[bucketKey] || [])) {
                    seen.add(user._id.toString());
                }
            }
            return seen;
        };

        const scheduledIds = getUniqueUserIds("scheduledForUsers");
        const completedIds = getUniqueUserIds("usersWhoCompleted");
        const notCompletedIds = getUniqueUserIds("usersWhoNotCompleted");
        const attemptingIds = getUniqueUserIds("usersWhoAttempting");

        // Suspicious activity: completed users whose total violations exceeded the limit
        const testIds = tests.map((t) => t._id);
        const testViolationMap = new Map(
            tests.map((t) => [t._id.toString(), t.maxViolationsAllowed ?? 50]),
        );

        let suspiciousCount = 0;
        if (completedIds.size > 0 && testIds.length > 0) {
            const completedObjectIds = [...completedIds].map(
                (id) => new mongoose.Types.ObjectId(id),
            );

            const violationRows = await AGHAssessmentResult.aggregate([
                {
                    $match: {
                        scheduledAghAssessment: { $in: testIds },
                        user: { $in: completedObjectIds },
                    },
                },
                {
                    $group: {
                        _id: "$user",
                        totalViolations: { $sum: { $ifNull: ["$violationsDone", 0] } },
                        testIds: { $addToSet: "$scheduledAghAssessment" },
                    },
                },
            ]);

            suspiciousCount = violationRows.filter((row) => {
                const maxAllowed = Math.max(
                    0,
                    ...row.testIds.map(
                        (tid) => testViolationMap.get(tid.toString()) ?? 0,
                    ),
                );
                return maxAllowed > 0 && row.totalViolations > maxAllowed;
            }).length;
        }

        const scheduledCount = scheduledIds.size;
        const suspiciousPercentage = scheduledCount
            ? Number(((suspiciousCount / scheduledCount) * 100).toFixed(2))
            : 0;

        const filterOptions = getAssessmentUserFilterOptions({
            scheduledForUsers: allTests.flatMap((t) => t.scheduledForUsers || []),
            usersWhoNotCompleted: allTests.flatMap(
                (t) => t.usersWhoNotCompleted || [],
            ),
            usersWhoCompleted: allTests.flatMap((t) => t.usersWhoCompleted || []),
            usersWhoAttempting: allTests.flatMap((t) => t.usersWhoAttempting || []),
        });

        return res.status(200).json({
            success: true,
            data: {
                name: group.name,
                scheduledCount,
                completedCount: completedIds.size,
                notCompletedCount: notCompletedIds.size,
                attemptingCount: attemptingIds.size,
                suspiciousCount,
                suspiciousPercentage,
                filterOptions: {
                    ...filterOptions,
                    assessmentTypes: [
                        ...new Set(allTests.map((t) => t.assessmentType).filter(Boolean)),
                    ],
                },
            },
        });
    } catch (error) {
        console.error("getGroupAssessmentStats error:", error);
        return res
            .status(500)
            .json({ success: false, message: error.message || "Server error" });
    }
};

const TAB_BUCKET_MAP = {
    scheduled: "scheduledForUsers",
    completed: "usersWhoCompleted",
    notCompleted: "usersWhoNotCompleted",
    attempting: "usersWhoAttempting",
};

const TAB_LABEL_MAP = {
    scheduled: "Scheduled",
    completed: "Completed",
    notCompleted: "Not_Completed",
    attempting: "Attempting",
};

exports.exportGroupAssessmentUserList = async (req, res) => {
    try {
        const { groupId } = req.params;
        const tab = normalizeFilterValue(req.query.tab) || "scheduled";
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid group id" });
        }

        const bucketKey = TAB_BUCKET_MAP[tab];
        if (!bucketKey) {
            return res.status(400).json({ success: false, message: "Invalid tab" });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        })
            .populate({
                path: "aghAssessments",
                select: `assessmentType ${bucketKey}`,
                populate: {
                    path: bucketKey,
                    select:
                        "firstName lastName email collegeRollNumber department year ugOrPg",
                },
            })
            .lean();

        if (!group) {
            return res
                .status(404)
                .json({ success: false, message: "Group not found" });
        }

        let tests = Array.isArray(group.aghAssessments) ? group.aghAssessments : [];
        if (assessmentType) {
            tests = tests.filter((t) => t.assessmentType === assessmentType);
        }

        const seen = new Set();
        const users = [];

        for (const test of tests) {
            for (const user of test[bucketKey] || []) {
                if (!user?._id) continue;
                if (!userMatchesAssessmentFilters(user, { department, year })) continue;
                const uid = user._id.toString();
                if (!seen.has(uid)) {
                    seen.add(uid);
                    users.push(user);
                }
            }
        }

        users.sort((a, b) => {
            const aName = `${a.firstName || ""} ${a.lastName || ""}`.trim();
            const bName = `${b.firstName || ""} ${b.lastName || ""}`.trim();
            return aName.localeCompare(bName);
        });

        const workbook = new ExcelJS.Workbook();
        workbook.creator = "AGH LMS";
        workbook.created = new Date();

        const worksheet = workbook.addWorksheet(TAB_LABEL_MAP[tab] || "Users");

        worksheet.addRow(["Group", group.name || "N/A"]);
        worksheet.addRow(["Tab", TAB_LABEL_MAP[tab] || tab]);
        if (department) worksheet.addRow(["Department Filter", department]);
        if (year) worksheet.addRow(["Year Filter", year]);
        worksheet.addRow(["Total Users", users.length]);
        worksheet.addRow([]);

        const headerRow = worksheet.addRow([
            "#",
            "Name",
            "Email",
            "Roll Number",
            "Department",
            "Year",
            "UG/PG",
        ]);

        headerRow.eachCell((cell) => {
            cell.font = { bold: true };
            cell.fill = {
                type: "pattern",
                pattern: "solid",
                fgColor: { argb: "FFEFF6FF" },
            };
        });

        users.forEach((user, i) => {
            worksheet.addRow([
                i + 1,
                [user.firstName, user.lastName].filter(Boolean).join(" ") || "N/A",
                user.email || "N/A",
                user.collegeRollNumber || "N/A",
                user.department || "N/A",
                user.year || "N/A",
                user.ugOrPg || "N/A",
            ]);
        });

        worksheet.columns.forEach((col) => {
            col.width = 22;
        });

        const tabLabel = TAB_LABEL_MAP[tab] || tab;
        const fileName = `${safeAghExportFileName(group.name)}_${tabLabel}_Users.xlsx`;

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("exportGroupAssessmentUserList error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Error exporting user list",
        });
    }
};

const getPagination = (req) => {
    const requestedLimit = req.query.limit;

    if (String(requestedLimit).toLowerCase() === "all") {
        return { page: 1, limit: "all", skip: 0, isUnlimited: true };
    }

    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
    const skip = (page - 1) * limit;

    return { page, limit, skip, isUnlimited: false };
};

const paginateArray = (items = [], page, limit) => {
    const total = items.length;

    if (String(limit).toLowerCase() === "all") {
        return {
            data: items,
            pagination: {
                total,
                page: 1,
                limit: "all",
                totalPages: 1,
                hasNextPage: false,
                hasPrevPage: false,
                nextPage: null,
                prevPage: null,
            },
        };
    }

    const totalPages = Math.ceil(total / limit) || 1;
    const start = (page - 1) * limit;
    const data = items.slice(start, start + limit);

    return {
        data,
        pagination: {
            total,
            page,
            limit,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
            nextPage: page < totalPages ? page + 1 : null,
            prevPage: page > 1 ? page - 1 : null,
        },
    };
};

const getGroupAssessmentTestsForResults = async (
    req,
    groupId,
    assessmentType,
) => {
    const group = await GroupedAGHAssessment.findOne({
        _id: groupId,
        admin: req.user.id,
    })
        .populate({
            path: "aghAssessments",
            select:
                "name assessmentType scheduledForUsers usersWhoCompleted usersWhoNotCompleted usersWhoAttempting maxViolationsAllowed",
            populate: [
                {
                    path: "scheduledForUsers",
                    select:
                        "firstName lastName email collegeRollNumber year ugOrPg department",
                },
                {
                    path: "usersWhoCompleted",
                    select:
                        "firstName lastName email collegeRollNumber year ugOrPg department",
                },
                {
                    path: "usersWhoNotCompleted",
                    select:
                        "firstName lastName email collegeRollNumber year ugOrPg department",
                },
                {
                    path: "usersWhoAttempting",
                    select:
                        "firstName lastName email collegeRollNumber year ugOrPg department",
                },
            ],
        })
        .lean();

    if (!group) return null;

    let tests = Array.isArray(group.aghAssessments) ? group.aghAssessments : [];

    if (assessmentType) {
        tests = tests.filter((test) => test.assessmentType === assessmentType);
    }

    return { group, tests };
};

exports.getGroupAssessmentCompletedResults = async (req, res) => {
    try {
        const { groupId } = req.params;
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const search = normalizeFilterValue(req.query.search);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);
        const { page, limit, skip, isUnlimited } = getPagination(req);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        const groupData = await getGroupAssessmentTestsForResults(
            req,
            groupId,
            assessmentType,
        );

        if (!groupData) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        const testIds = groupData.tests.map((test) => test._id);

        if (testIds.length === 0) {
            return res.status(200).json({
                success: true,
                data: [],
                pagination: {
                    total: 0,
                    page,
                    limit,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPrevPage: false,
                    nextPage: null,
                    prevPage: null,
                },
            });
        }

        const userMatchClauses = [];

        if (department) {
            userMatchClauses.push({
                "user.department": {
                    $regex: `^${escapeRegex(department)}$`,
                    $options: "i",
                },
            });
        }

        if (year) {
            userMatchClauses.push({
                $expr: {
                    $eq: [{ $toString: "$user.year" }, year],
                },
            });
        }

        if (search) {
            const searchRegex = escapeRegex(search);

            userMatchClauses.push({
                $or: [
                    { "user.firstName": { $regex: searchRegex, $options: "i" } },
                    { "user.lastName": { $regex: searchRegex, $options: "i" } },
                    { "user.email": { $regex: searchRegex, $options: "i" } },
                    {
                        "user.collegeRollNumber": {
                            $regex: searchRegex,
                            $options: "i",
                        },
                    },
                    {
                        $expr: {
                            $regexMatch: {
                                input: {
                                    $concat: [
                                        { $ifNull: ["$user.firstName", ""] },
                                        " ",
                                        { $ifNull: ["$user.lastName", ""] },
                                    ],
                                },
                                regex: searchRegex,
                                options: "i",
                            },
                        },
                    },
                ],
            });
        }

        const userMatchStage =
            userMatchClauses.length > 0
                ? [{ $match: { $and: userMatchClauses } }]
                : [];

        const basePipeline = [
            {
                $match: {
                    scheduledAghAssessment: { $in: testIds },
                },
            },
            {
                $lookup: {
                    from: User.collection.name,
                    localField: "user",
                    foreignField: "_id",
                    as: "user",
                },
            },
            { $unwind: "$user" },
            {
                $lookup: {
                    from: AGHAssessment.collection.name,
                    localField: "scheduledAghAssessment",
                    foreignField: "_id",
                    as: "scheduledAssessment",
                },
            },
            {
                $unwind: {
                    path: "$scheduledAssessment",
                    preserveNullAndEmptyArrays: true,
                },
            },
            ...userMatchStage,
        ];

        const [aggregateResult] = await AGHAssessmentResult.aggregate([
            ...basePipeline,
            {
                $group: {
                    _id: "$user._id",
                    user: {
                        $first: {
                            _id: "$user._id",
                            firstName: "$user.firstName",
                            lastName: "$user.lastName",
                            email: "$user.email",
                            collegeRollNumber: "$user.collegeRollNumber",
                            year: "$user.year",
                            ugOrPg: "$user.ugOrPg",
                            department: "$user.department",
                        },
                    },
                    assessments: {
                        $addToSet: {
                            _id: "$scheduledAssessment._id",
                            name: "$scheduledAssessment.name",
                            assessmentType: "$scheduledAssessment.assessmentType",
                        },
                    },
                    obtainedMarks: { $sum: { $ifNull: ["$obtainedMarks", 0] } },
                    totalMarks: { $sum: { $ifNull: ["$totalMarks", 0] } },
                    correct: { $sum: { $ifNull: ["$correct", 0] } },
                    wrong: { $sum: { $ifNull: ["$wrong", 0] } },
                    unattempted: { $sum: { $ifNull: ["$unattempted", 0] } },
                    violationsDone: { $sum: { $ifNull: ["$violationsDone", 0] } },
                    timeTakenInMs: { $sum: { $ifNull: ["$timeTakenInMs", 0] } },
                    maxViolationsAllowed: {
                        $max: { $ifNull: ["$scheduledAssessment.maxViolationsAllowed", 0] },
                    },
                },
            },
            {
                $addFields: {
                    percentage: {
                        $cond: [
                            { $gt: ["$totalMarks", 0] },
                            {
                                $round: [
                                    {
                                        $multiply: [
                                            { $divide: ["$obtainedMarks", "$totalMarks"] },
                                            100,
                                        ],
                                    },
                                    2,
                                ],
                            },
                            0,
                        ],
                    },
                },
            },
            {
                $addFields: {
                    statusLabel: {
                        $cond: [{ $gte: ["$percentage", 35] }, "Pass", "Fail"],
                    },
                },
            },
            {
                $sort: {
                    obtainedMarks: -1,
                    timeTakenInMs: 1,
                },
            },
            {
                $facet: {
                    total: [{ $count: "count" }],
                    data: isUnlimited ? [] : [{ $skip: skip }, { $limit: limit }],
                },
            },
        ]);

        const rows = aggregateResult?.data || [];
        const total = aggregateResult?.total?.[0]?.count || 0;
        const totalPages = isUnlimited ? 1 : Math.ceil(total / limit) || 1;

        const pageUserIds = rows.map((row) => row._id);

        const sectionsByUser = new Map();

        if (pageUserIds.length > 0) {
            const sectionRows = await AGHAssessmentResult.aggregate([
                ...basePipeline,
                {
                    $match: {
                        "user._id": { $in: pageUserIds },
                    },
                },
                {
                    $unwind: {
                        path: "$sections",
                        preserveNullAndEmptyArrays: false,
                    },
                },
                {
                    $group: {
                        _id: {
                            userId: "$user._id",
                            sectionKey: {
                                $toLower: {
                                    $ifNull: ["$sections.sectionName", "Untitled Section"],
                                },
                            },
                        },
                        sectionName: {
                            $first: {
                                $ifNull: ["$sections.sectionName", "Untitled Section"],
                            },
                        },
                        totalMarks: { $sum: { $ifNull: ["$sections.totalMarks", 0] } },
                        obtainedMarks: {
                            $sum: { $ifNull: ["$sections.obtainedMarks", 0] },
                        },
                    },
                },
                {
                    $addFields: {
                        percentage: {
                            $cond: [
                                { $gt: ["$totalMarks", 0] },
                                {
                                    $round: [
                                        {
                                            $multiply: [
                                                { $divide: ["$obtainedMarks", "$totalMarks"] },
                                                100,
                                            ],
                                        },
                                        2,
                                    ],
                                },
                                0,
                            ],
                        },
                    },
                },
                {
                    $group: {
                        _id: "$_id.userId",
                        sections: {
                            $push: {
                                sectionName: "$sectionName",
                                totalMarks: "$totalMarks",
                                obtainedMarks: "$obtainedMarks",
                                percentage: "$percentage",
                            },
                        },
                    },
                },
            ]);

            sectionRows.forEach((row) => {
                sectionsByUser.set(row._id.toString(), row.sections || []);
            });
        }

        const data = rows.map((row) => ({
            _id: row._id,
            user: row.user,
            assessments: (row.assessments || []).filter(
                (assessment) => assessment._id,
            ),
            sections: sectionsByUser.get(row._id.toString()) || [],
            obtainedMarks: row.obtainedMarks || 0,
            totalMarks: row.totalMarks || 0,
            percentage: row.percentage || 0,
            correct: row.correct || 0,
            wrong: row.wrong || 0,
            unattempted: row.unattempted || 0,
            violationsDone: row.violationsDone || 0,
            timeTakenInMs: row.timeTakenInMs || 0,
            statusLabel: row.statusLabel || "Fail",
            maxViolationsAllowed: row.maxViolationsAllowed || 0,
        }));

        return res.status(200).json({
            success: true,
            data,
            pagination: {
                total,
                page: isUnlimited ? 1 : page,
                limit,
                totalPages,
                hasNextPage: isUnlimited ? false : page < totalPages,
                hasPrevPage: isUnlimited ? false : page > 1,
                nextPage: !isUnlimited && page < totalPages ? page + 1 : null,
                prevPage: !isUnlimited && page > 1 ? page - 1 : null,
            },
        });
    } catch (error) {
        console.error("getGroupAssessmentCompletedResults error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Error fetching completed group results",
        });
    }
};

exports.getGroupAssessmentSectionPerformance = async (req, res) => {
    try {
        const { groupId } = req.params;
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid group id" });
        }

        const groupData =
            await GroupedAGHAssessment.findById(groupId).select("aghAssessments");
        if (!groupData) {
            return res
                .status(404)
                .json({ success: false, message: "Group not found" });
        }

        const testIds = groupData.aghAssessments || [];

        if (testIds.length === 0) {
            return res.status(200).json({ success: true, data: [] });
        }

        const userMatchClauses = [];

        if (department) {
            userMatchClauses.push({
                "user.department": {
                    $regex: `^${escapeRegex(department)}$`,
                    $options: "i",
                },
            });
        }

        if (year) {
            userMatchClauses.push({
                $expr: { $eq: [{ $toString: "$user.year" }, year] },
            });
        }

        const userLookupStage =
            userMatchClauses.length > 0
                ? [
                    {
                        $lookup: {
                            from: User.collection.name,
                            localField: "user",
                            foreignField: "_id",
                            as: "user",
                        },
                    },
                    { $unwind: "$user" },
                    { $match: { $and: userMatchClauses } },
                ]
                : [];

        const results = await AGHAssessmentResult.aggregate([
            { $match: { scheduledAghAssessment: { $in: testIds } } },
            ...userLookupStage,
            { $unwind: "$sections" },
            {
                $group: {
                    _id: { sectionName: "$sections.sectionName" },
                    avgSectionPercentage: {
                        $avg: {
                            $cond: [
                                { $gt: ["$sections.totalMarks", 0] },
                                {
                                    $multiply: [
                                        {
                                            $divide: [
                                                "$sections.obtainedMarks",
                                                "$sections.totalMarks",
                                            ],
                                        },
                                        100,
                                    ],
                                },
                                null,
                            ],
                        },
                    },
                },
            },
            {
                $project: {
                    _id: 0,
                    sectionName: "$_id.sectionName",
                    avgSectionPercentage: { $round: ["$avgSectionPercentage", 2] },
                },
            },
            { $sort: { sectionName: 1 } },
        ]);

        return res.status(200).json({ success: true, data: results });
    } catch (error) {
        console.error("getGroupAssessmentSectionPerformance error:", error);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

exports.getGroupAssessmentProgressDistribution = async (req, res) => {
    try {
        const { groupId } = req.params;
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const assessmentType = normalizeFilterValue(req.query.assessmentType);

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid group id" });
        }

        const groupData =
            await GroupedAGHAssessment.findById(groupId).select("aghAssessments");
        if (!groupData) {
            return res
                .status(404)
                .json({ success: false, message: "Group not found" });
        }

        const testIds = groupData?.aghAssessments || [];

        const empty = {
            range_0_24: 0,
            range_25_49: 0,
            range_50_74: 0,
            range_75_100: 0,
        };

        if (testIds.length === 0) {
            return res.status(200).json({ success: true, data: empty });
        }

        const userMatchClauses = [];

        if (department) {
            userMatchClauses.push({
                "user.department": {
                    $regex: `^${escapeRegex(department)}$`,
                    $options: "i",
                },
            });
        }

        if (year) {
            userMatchClauses.push({
                $expr: { $eq: [{ $toString: "$user.year" }, year] },
            });
        }

        const userMatchStage =
            userMatchClauses.length > 0
                ? [{ $match: { $and: userMatchClauses } }]
                : [];

        const [result] = await AGHAssessmentResult.aggregate([
            { $match: { scheduledAghAssessment: { $in: testIds } } },
            {
                $lookup: {
                    from: User.collection.name,
                    localField: "user",
                    foreignField: "_id",
                    as: "user",
                },
            },
            { $unwind: "$user" },
            ...userMatchStage,
            // Combine all test marks per user into a single percentage
            {
                $group: {
                    _id: "$user._id",
                    obtainedMarks: { $sum: { $ifNull: ["$obtainedMarks", 0] } },
                    totalMarks: { $sum: { $ifNull: ["$totalMarks", 0] } },
                },
            },
            {
                $addFields: {
                    percentage: {
                        $cond: [
                            { $gt: ["$totalMarks", 0] },
                            {
                                $round: [
                                    {
                                        $multiply: [
                                            { $divide: ["$obtainedMarks", "$totalMarks"] },
                                            100,
                                        ],
                                    },
                                    2,
                                ],
                            },
                            0,
                        ],
                    },
                },
            },
            // Distribution grouping from the provided query (adapted: _id: null for overall)
            {
                $group: {
                    _id: null,
                    range_0_24: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $gte: ["$percentage", 0] },
                                        { $lte: ["$percentage", 24] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    range_25_49: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $gte: ["$percentage", 25] },
                                        { $lte: ["$percentage", 49] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    range_50_74: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $gte: ["$percentage", 50] },
                                        { $lte: ["$percentage", 74] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                    range_75_100: {
                        $sum: {
                            $cond: [
                                {
                                    $and: [
                                        { $gte: ["$percentage", 75] },
                                        { $lte: ["$percentage", 100] },
                                    ],
                                },
                                1,
                                0,
                            ],
                        },
                    },
                },
            },
            {
                $project: {
                    _id: 0,
                    range_0_24: 1,
                    range_25_49: 1,
                    range_50_74: 1,
                    range_75_100: 1,
                },
            },
        ]);

        return res.status(200).json({ success: true, data: result || empty });
    } catch (error) {
        console.error("getGroupAssessmentProgressDistribution error:", error);
        return res.status(500).json({ success: false, message: "Server error" });
    }
};

exports.getGroupAssessmentUserBucketResults = async (req, res) => {
    try {
        const { groupId } = req.params;
        const tab = normalizeFilterValue(req.query.tab) || "scheduled";
        const department = normalizeFilterValue(req.query.department);
        const year = normalizeFilterValue(req.query.year);
        const search = normalizeFilterValue(req.query.search).toLowerCase();
        const assessmentType = normalizeFilterValue(req.query.assessmentType);
        const { page, limit } = getPagination(req);

        if (!["scheduled", "notCompleted", "attempting"].includes(tab)) {
            return res.status(400).json({
                success: false,
                message: "Invalid tab",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        const groupData = await getGroupAssessmentTestsForResults(
            req,
            groupId,
            assessmentType,
        );

        if (!groupData) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        const { tests } = groupData;

        const userMatchesSearch = (user) => {
            if (!search) return true;

            const haystack = [
                user?.firstName,
                user?.lastName,
                user?.email,
                user?.collegeRollNumber,
                [user?.firstName, user?.lastName].filter(Boolean).join(" "),
            ]
                .filter(Boolean)
                .join(" ")
                .toLowerCase();

            return haystack.includes(search);
        };

        const filterUsers = (users = []) =>
            (Array.isArray(users) ? users : []).filter(
                (user) =>
                    userMatchesAssessmentFilters(user, { department, year }) &&
                    userMatchesSearch(user),
            );

        let bucketKey = "scheduledForUsers";
        let statusLabel = "Scheduled";

        if (tab === "notCompleted") {
            bucketKey = "usersWhoNotCompleted";
            statusLabel = "Not Completed";
        }

        if (tab === "attempting") {
            bucketKey = "usersWhoAttempting";
            statusLabel = "Attempting";
        }

        const userMap = new Map();

        for (const test of tests) {
            const users = filterUsers(test[bucketKey] || []);

            for (const user of users) {
                const userId = user._id.toString();

                if (!userMap.has(userId)) {
                    userMap.set(userId, {
                        _id: user._id,
                        user,
                        assessments: [],
                        obtainedMarks: 0,
                        totalMarks: 0,
                        percentage: 0,
                        correct: 0,
                        wrong: 0,
                        unattempted: 0,
                        violationsDone: 0,
                        timeTakenInMs: 0,
                        statusLabel,
                        maxViolationsAllowed: test.maxViolationsAllowed || 0,
                    });
                }

                const row = userMap.get(userId);

                if (
                    !row.assessments.some(
                        (assessment) => assessment._id.toString() === test._id.toString(),
                    )
                ) {
                    row.assessments.push({
                        _id: test._id,
                        name: test.name,
                        assessmentType: test.assessmentType,
                    });
                }

                row.maxViolationsAllowed = Math.max(
                    row.maxViolationsAllowed || 0,
                    test.maxViolationsAllowed || 0,
                );
            }
        }

        const rows = Array.from(userMap.values()).sort((a, b) => {
            const aName =
                `${a.user?.firstName || ""} ${a.user?.lastName || ""}`.trim();
            const bName =
                `${b.user?.firstName || ""} ${b.user?.lastName || ""}`.trim();

            return aName.localeCompare(bName);
        });

        const paginated = paginateArray(rows, page, limit);

        return res.status(200).json({
            success: true,
            ...paginated,
        });
    } catch (error) {
        console.error("getGroupAssessmentUserBucketResults error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Error fetching group assessment user list",
        });
    }
};

const AGH_GROUP_EXPORT_GRADES = ["A", "B", "C", "D", "AB"];

const getAghExportId = (value) =>
    value?._id?.toString?.() || value?.toString?.() || "";

const getAghExportFullName = (user = {}) =>
    [user.firstName, user.lastName].filter(Boolean).join(" ").trim();

const getAghExportDepartment = (user = {}) =>
    user.department || user.deparment || "N/A";

const getAghExportGrade = (percentage, isAbsent = false) => {
    if (isAbsent) return "AB";

    const value = Number(percentage) || 0;

    if (value >= 75) return "A";
    if (value >= 50) return "B";
    if (value >= 25) return "C";
    return "D";
};

const safeAghExportFileName = (name) =>
    String(name || "combined-result")
        .replace(/[\\/?*[\]:"]/g, " ")
        .replace(/\s+/g, "_")
        .slice(0, 80);

const normalizeAghExportSectionName = (name) =>
    String(name || "Untitled Section")
        .trim()
        .toLowerCase();

const buildAghExportSectionList = (group = {}, completedRows = []) => {
    const map = new Map();

    (group.aghAssessments || group.tests || []).forEach((test) => {
        (test.sections || []).forEach((section) => {
            const name = section.name || section.sectionName || "Untitled Section";
            const key = normalizeAghExportSectionName(name);

            if (!map.has(key)) {
                map.set(key, name);
            }
        });
    });

    completedRows.forEach((row) => {
        (row.sections || []).forEach((section) => {
            const name = section.sectionName || section.name || "Untitled Section";
            const key = normalizeAghExportSectionName(name);

            if (!map.has(key)) {
                map.set(key, name);
            }
        });
    });

    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
};

const addAghExportBorder = (cell) => {
    cell.border = {
        top: { style: "thin" },
        left: { style: "thin" },
        bottom: { style: "thin" },
        right: { style: "thin" },
    };
};

const styleAghExportHeaderCell = (cell) => {
    addAghExportBorder(cell);
    cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
    };
    cell.font = {
        bold: true,
        size: 12,
    };
};

const styleAghExportDataCell = (cell) => {
    addAghExportBorder(cell);
    cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true,
    };
};

const buildAghExportDepartmentSummary = (
    group = {},
    scheduledUsers = [],
    completedRows = [],
) => {
    const completedMap = new Map();

    completedRows.forEach((row) => {
        completedMap.set(getAghExportId(row.user || row), row);
    });

    const departments = new Map();
    const sectionList = buildAghExportSectionList(group, completedRows);

    scheduledUsers.forEach((user) => {
        const department = getAghExportDepartment(user);

        if (!departments.has(department)) {
            departments.set(department, {
                department,
                studentsCount: 0,
                overall: { A: 0, B: 0, C: 0, D: 0, AB: 0 },
                sections: {},
            });

            sectionList.forEach((section) => {
                departments.get(department).sections[section.key] = {
                    sectionName: section.name,
                    A: 0,
                    B: 0,
                    C: 0,
                    D: 0,
                    AB: 0,
                };
            });
        }

        const deptRow = departments.get(department);
        const completedRow = completedMap.get(getAghExportId(user));

        deptRow.studentsCount += 1;

        const overallGrade = completedRow
            ? getAghExportGrade(completedRow.percentage)
            : "AB";

        deptRow.overall[overallGrade] += 1;

        sectionList.forEach((sectionInfo) => {
            const sectionResult = completedRow?.sections?.find(
                (section) =>
                    normalizeAghExportSectionName(section.sectionName || section.name) ===
                    sectionInfo.key,
            );

            const sectionGrade = sectionResult
                ? getAghExportGrade(sectionResult.percentage)
                : "AB";

            deptRow.sections[sectionInfo.key][sectionGrade] += 1;
        });
    });

    return {
        sectionList,
        rows: Array.from(departments.values()).sort((a, b) =>
            a.department.localeCompare(b.department),
        ),
    };
};

const addAghGroupSummarySheet = (
    workbook,
    group,
    groupName,
    scheduledUsers,
    completedRows,
) => {
    const worksheet = workbook.addWorksheet("Department Summary");
    const { sectionList, rows } = buildAghExportDepartmentSummary(
        group,
        scheduledUsers,
        completedRows,
    );

    worksheet.mergeCells(1, 1, 1, 2);
    worksheet.getCell(1, 1).value = groupName || "Combined Result";
    styleAghExportHeaderCell(worksheet.getCell(1, 1));

    worksheet.mergeCells(1, 3, 1, 7);
    worksheet.getCell(1, 3).value = "Overall";
    styleAghExportHeaderCell(worksheet.getCell(1, 3));

    let col = 8;

    sectionList.forEach((section) => {
        worksheet.mergeCells(1, col, 1, col + 4);
        worksheet.getCell(1, col).value = section.name;
        styleAghExportHeaderCell(worksheet.getCell(1, col));
        col += 5;
    });

    worksheet.getCell(2, 1).value = "Department";
    worksheet.getCell(2, 2).value = "Students Count";
    styleAghExportHeaderCell(worksheet.getCell(2, 1));
    styleAghExportHeaderCell(worksheet.getCell(2, 2));

    col = 3;

    AGH_GROUP_EXPORT_GRADES.forEach((grade) => {
        worksheet.getCell(2, col).value = grade;
        styleAghExportHeaderCell(worksheet.getCell(2, col));
        col += 1;
    });

    sectionList.forEach(() => {
        AGH_GROUP_EXPORT_GRADES.forEach((grade) => {
            worksheet.getCell(2, col).value = grade;
            styleAghExportHeaderCell(worksheet.getCell(2, col));
            col += 1;
        });
    });

    rows.forEach((row, rowIndex) => {
        const excelRow = rowIndex + 3;

        worksheet.getCell(excelRow, 1).value = row.department;
        worksheet.getCell(excelRow, 2).value = row.studentsCount;

        styleAghExportDataCell(worksheet.getCell(excelRow, 1));
        styleAghExportDataCell(worksheet.getCell(excelRow, 2));

        let dataCol = 3;

        AGH_GROUP_EXPORT_GRADES.forEach((grade) => {
            worksheet.getCell(excelRow, dataCol).value = row.overall[grade] || 0;
            styleAghExportDataCell(worksheet.getCell(excelRow, dataCol));
            dataCol += 1;
        });

        sectionList.forEach((section) => {
            AGH_GROUP_EXPORT_GRADES.forEach((grade) => {
                worksheet.getCell(excelRow, dataCol).value =
                    row.sections[section.key]?.[grade] || 0;
                styleAghExportDataCell(worksheet.getCell(excelRow, dataCol));
                dataCol += 1;
            });
        });
    });

    const totalRowNumber = rows.length + 3;
    worksheet.getCell(totalRowNumber, 1).value = "Total";
    worksheet.getCell(totalRowNumber, 2).value = rows.reduce(
        (sum, row) => sum + row.studentsCount,
        0,
    );

    styleAghExportHeaderCell(worksheet.getCell(totalRowNumber, 1));
    styleAghExportHeaderCell(worksheet.getCell(totalRowNumber, 2));

    for (let columnIndex = 3; columnIndex < col; columnIndex += 1) {
        let total = 0;

        for (let rowIndex = 3; rowIndex < totalRowNumber; rowIndex += 1) {
            total += Number(worksheet.getCell(rowIndex, columnIndex).value) || 0;
        }

        worksheet.getCell(totalRowNumber, columnIndex).value = total;
        styleAghExportHeaderCell(worksheet.getCell(totalRowNumber, columnIndex));
    }

    worksheet.columns.forEach((column, index) => {
        column.width = index < 2 ? 18 : 10;
    });

    worksheet.views = [{ state: "frozen", xSplit: 2, ySplit: 2 }];
};

const addAghGroupStudentSheet = (
    workbook,
    group,
    scheduledUsers,
    completedRows,
) => {
    const worksheet = workbook.addWorksheet("Student Results");
    const completedMap = new Map();
    const sectionList = buildAghExportSectionList(group, completedRows);

    completedRows.forEach((row) => {
        completedMap.set(getAghExportId(row.user || row), row);
    });

    const totalMarks = sectionList.reduce(
        (sum, section) => sum + (Number(section.totalMarks) || 0),
        0,
    );

    const maxViolationsAllowed = Math.max(
        0,
        ...(completedRows || []).map(
            (row) => Number(row.maxViolationsAllowed) || 0,
        ),
        ...(group?.tests || group?.aghAssessments || []).map(
            (test) => Number(test.maxViolationsAllowed) || 0,
        ),
    );

    const headers = ["Name", "Email", "Roll No.", "Department", "Year"];

    sectionList.forEach((section) => {
        headers.push(
            `${section.name} (${Number(section.totalMarks) || 0} Marks)`,
            `${section.name} Percentage`,
        );
    });

    headers.push(
        `Overall Marks (${totalMarks} Marks)`,
        "Overall Percentage",
        "Correct",
        "Wrong",
        "Un attempted",
        `Violations (${maxViolationsAllowed || 5})`,
    );

    worksheet.addRow(headers);
    worksheet.getRow(1).eachCell((cell) => styleAghExportHeaderCell(cell));

    scheduledUsers
        .slice()
        .sort((a, b) => {
            const departmentCompare = getAghExportDepartment(a).localeCompare(
                getAghExportDepartment(b),
            );

            if (departmentCompare) return departmentCompare;

            return getAghExportFullName(a).localeCompare(getAghExportFullName(b));
        })
        .forEach((user) => {
            const completedRow = completedMap.get(getAghExportId(user));
            const isAbsent = !completedRow;

            const row = [
                getAghExportFullName(user),
                user.email || "N/A",
                user.collegeRollNumber || "N/A",
                getAghExportDepartment(user),
                user.year || "N/A",
            ];

            sectionList.forEach((sectionInfo) => {
                const sectionResult = completedRow?.sections?.find(
                    (section) =>
                        normalizeAghExportSectionName(
                            section.sectionName || section.name,
                        ) === sectionInfo.key,
                );

                if (!sectionResult) {
                    row.push("AB", "AB");
                    return;
                }

                row.push(
                    sectionResult.obtainedMarks || 0,
                    sectionResult.percentage || 0,
                );
            });

            row.push(
                isAbsent ? "AB" : completedRow.obtainedMarks || 0,
                isAbsent ? "AB" : completedRow.percentage || 0,
                isAbsent ? "AB" : completedRow.correct || 0,
                isAbsent ? "AB" : completedRow.wrong || 0,
                isAbsent ? "AB" : completedRow.unattempted || 0,
                isAbsent ? "AB" : completedRow.violationsDone || 0,
            );

            worksheet.addRow(row);
        });

    worksheet.eachRow((row, rowIndex) => {
        row.eachCell((cell) => {
            if (rowIndex === 1) {
                styleAghExportHeaderCell(cell);
            } else {
                styleAghExportDataCell(cell);
            }
        });
    });

    worksheet.columns.forEach((column, index) => {
        if (index === 0) {
            column.width = 26;
            return;
        }

        if (index === 1) {
            column.width = 34;
            return;
        }

        if (index >= 5 && index < 5 + sectionList.length * 2) {
            column.width = 24;
            return;
        }

        column.width = 18;
    });

    worksheet.views = [{ state: "frozen", ySplit: 1 }];
};

const addAghGroupGradeSheet = (workbook) => {
    const worksheet = workbook.addWorksheet("Grade Scale");

    const rows = [
        ["Grade", "Percentage"],
        ["A", "100 - 75"],
        ["B", "74 - 50"],
        ["C", "49 - 25"],
        ["D", "24 - 0"],
        ["AB", "Absent / Not Attended"],
    ];

    rows.forEach((row) => worksheet.addRow(row));

    worksheet.eachRow((row, rowIndex) => {
        row.eachCell((cell) => {
            if (rowIndex === 1) {
                styleAghExportHeaderCell(cell);
            } else {
                styleAghExportDataCell(cell);
            }
        });
    });

    worksheet.columns = [{ width: 14 }, { width: 24 }];
};

const buildAghGroupCompletedRowsForExport = async (testIds = []) => {
    const results = await AGHAssessmentResult.find({
        scheduledAghAssessment: { $in: testIds },
    })
        .populate(
            "user",
            "firstName lastName email collegeRollNumber year ugOrPg department",
        )
        .populate(
            "scheduledAghAssessment",
            "name assessmentType maxViolationsAllowed",
        )
        .sort({ obtainedMarks: -1, timeTakenInMs: 1 })
        .lean();

    const combinedMap = new Map();

    for (const result of results) {
        if (!result.user) continue;

        const userId = result.user._id.toString();

        if (!combinedMap.has(userId)) {
            combinedMap.set(userId, {
                _id: userId,
                user: result.user,
                assessments: [],
                sectionsMap: {},
                obtainedMarks: 0,
                totalMarks: 0,
                percentage: 0,
                correct: 0,
                wrong: 0,
                unattempted: 0,
                violationsDone: 0,
                timeTakenInMs: 0,
                statusLabel: "Pass",
                maxViolationsAllowed:
                    result.scheduledAghAssessment?.maxViolationsAllowed || 0,
            });
        }

        const row = combinedMap.get(userId);

        row.obtainedMarks += Number(result.obtainedMarks) || 0;
        row.totalMarks += Number(result.totalMarks) || 0;
        row.correct += Number(result.correct) || 0;
        row.wrong += Number(result.wrong) || 0;
        row.unattempted += Number(result.unattempted) || 0;
        row.violationsDone += Number(result.violationsDone) || 0;
        row.timeTakenInMs += Number(result.timeTakenInMs) || 0;

        row.maxViolationsAllowed = Math.max(
            row.maxViolationsAllowed || 0,
            result.scheduledAghAssessment?.maxViolationsAllowed || 0,
        );

        (result.sections || []).forEach((section) => {
            const sectionName =
                section.sectionName || section.name || "Untitled Section";
            const sectionKey = normalizeAghExportSectionName(sectionName);

            if (!row.sectionsMap[sectionKey]) {
                row.sectionsMap[sectionKey] = {
                    sectionName,
                    totalMarks: 0,
                    obtainedMarks: 0,
                };
            }

            row.sectionsMap[sectionKey].totalMarks += Number(section.totalMarks) || 0;
            row.sectionsMap[sectionKey].obtainedMarks +=
                Number(section.obtainedMarks) || 0;
        });

        const assessmentId = result.scheduledAghAssessment?._id?.toString();

        if (
            assessmentId &&
            !row.assessments.some(
                (assessment) => assessment._id?.toString() === assessmentId,
            )
        ) {
            row.assessments.push({
                _id: result.scheduledAghAssessment?._id,
                name: result.scheduledAghAssessment?.name,
                assessmentType: result.scheduledAghAssessment?.assessmentType,
            });
        }
    }

    return Array.from(combinedMap.values())
        .map((row) => {
            const percentage = row.totalMarks
                ? Number(((row.obtainedMarks / row.totalMarks) * 100).toFixed(2))
                : 0;

            const sections = Object.values(row.sectionsMap || {}).map((section) => ({
                ...section,
                percentage: section.totalMarks
                    ? Number(
                        ((section.obtainedMarks / section.totalMarks) * 100).toFixed(2),
                    )
                    : 0,
            }));

            delete row.sectionsMap;

            return {
                ...row,
                sections,
                percentage,
                statusLabel: percentage >= 35 ? "Pass" : "Fail",
            };
        })
        .sort((a, b) => {
            if (b.obtainedMarks !== a.obtainedMarks) {
                return b.obtainedMarks - a.obtainedMarks;
            }

            return a.timeTakenInMs - b.timeTakenInMs;
        });
};

exports.exportGroupAssessmentCombinedResult = async (req, res) => {
    try {
        const { groupId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        })
            .populate({
                path: "aghAssessments",
                select:
                    "name assessmentType duration startDateTime endDateTime scheduledForUsers sections maxViolationsAllowed",
                populate: {
                    path: "scheduledForUsers",
                    select:
                        "firstName lastName email collegeRollNumber year ugOrPg department",
                },
            })
            .lean();

        if (!group) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        const tests = Array.isArray(group.aghAssessments)
            ? group.aghAssessments
            : [];

        const testIds = tests.map((test) => test._id);

        const scheduledUserMap = new Map();

        tests.forEach((test) => {
            (test.scheduledForUsers || []).forEach((user) => {
                const userId = getAghExportId(user);

                if (userId && !scheduledUserMap.has(userId)) {
                    scheduledUserMap.set(userId, user);
                }
            });
        });

        const scheduledUsers = Array.from(scheduledUserMap.values());
        const completedRows = await buildAghGroupCompletedRowsForExport(testIds);

        const workbook = new ExcelJS.Workbook();
        workbook.creator = "AGH LMS";
        workbook.created = new Date();

        const exportGroup = {
            ...group,
            tests,
        };

        addAghGroupSummarySheet(
            workbook,
            exportGroup,
            group.name || "Combined Result",
            scheduledUsers,
            completedRows,
        );
        addAghGroupStudentSheet(
            workbook,
            exportGroup,
            scheduledUsers,
            completedRows,
        );
        addAghGroupGradeSheet(workbook);

        const fileName = `${safeAghExportFileName(group.name)}.xlsx`;

        res.setHeader(
            "Content-Type",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        );
        res.setHeader("Content-Disposition", `attachment; filename="${fileName}"`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error("exportGroupAssessmentCombinedResult error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Error exporting group assessment result",
        });
    }
};

exports.addAssessmentsToGroup = async (req, res) => {
    const session = await mongoose.startSession();
    try {
        session.startTransaction();

        const { groupId } = req.params;
        const requestBody = parseAssessmentRequestBody(req);
        const { newAssessments: rawNewAssessments = [], assessmentIds = [] } =
            requestBody;

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        const hasNew =
            Array.isArray(rawNewAssessments) && rawNewAssessments.length > 0;
        const hasExisting =
            Array.isArray(assessmentIds) && assessmentIds.length > 0;

        if (!hasNew && !hasExisting) {
            await session.abortTransaction();
            session.endSession();
            return res.status(400).json({
                success: false,
                message: "Provide newAssessments to create or assessmentIds to link",
            });
        }

        if (hasNew) {
            for (let i = 0; i < rawNewAssessments.length; i++) {
                const err = validateAssessmentInput(
                    rawNewAssessments[i],
                    `Assessment ${i + 1}`,
                );
                if (err) {
                    await session.abortTransaction();
                    session.endSession();
                    return res.status(400).json({ success: false, message: err });
                }
            }
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        }).session(session);

        if (!group) {
            await session.abortTransaction();
            session.endSession();
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        if (hasExisting) {
            const invalidId = assessmentIds.find(
                (id) => !mongoose.Types.ObjectId.isValid(id),
            );
            if (invalidId) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message: `Invalid assessment id: ${invalidId}`,
                });
            }

            const foundCount = await AGHAssessment.countDocuments({
                _id: { $in: assessmentIds },
                admin: req.user.id,
            });
            if (foundCount !== assessmentIds.length) {
                await session.abortTransaction();
                session.endSession();
                return res.status(400).json({
                    success: false,
                    message:
                        "One or more assessment ids are invalid or do not belong to you",
                });
            }
        }

        const newAssessments = hasNew
            ? await attachGroupInlineMcqImageUrls(rawNewAssessments, req.files || {})
            : [];

        const admin = await Admin.findById(req.user.id)
            .select("totalTabSwitches")
            .session(session);

        const createdAssessments = [];

        if (hasNew) {
            for (const assessment of newAssessments) {
                const sectionsWithMcqs = await createInlineMcqQuestions(
                    assessment.sections || [],
                    req.user.id,
                    session,
                );

                const timerRunType =
                    assessment.isSectionWise === "yes" ? "Section" : "Assessment";

                const assessmentObject = {
                    ...assessment,
                    sections: sectionsWithMcqs,
                    timerRunType,
                    usersWhoNotCompleted: assessment.scheduledForUsers,
                    admin: req.user.id,
                    createdBy: getAghCreatedByRole(req?.user?.accountType),
                    groupId: group._id,
                };

                if (admin?.totalTabSwitches > 0) {
                    assessmentObject.maxViolationsAllowed = admin.totalTabSwitches;
                }

                const [created] = await AGHAssessment.create([assessmentObject], {
                    session,
                });
                createdAssessments.push(created);
            }
        }

        if (hasExisting) {
            await AGHAssessment.updateMany(
                { _id: { $in: assessmentIds }, admin: req.user.id },
                { $set: { groupId: group._id } },
                { session },
            );
        }

        const allIdsToAdd = [
            ...createdAssessments.map((a) => a._id),
            ...assessmentIds,
        ];

        await GroupedAGHAssessment.findByIdAndUpdate(
            groupId,
            { $addToSet: { aghAssessments: { $each: allIdsToAdd } } },
            { session },
        );

        await session.commitTransaction();
        session.endSession();

        const updated = await GroupedAGHAssessment.findById(groupId).lean();

        return res.status(200).json({
            success: true,
            message: "Assessments added to group",
            data: {
                group: updated,
                createdAssessments,
                linkedAssessmentIds: assessmentIds,
            },
        });
    } catch (error) {
        await session.abortTransaction();
        session.endSession();
        console.error("addAssessmentsToGroup error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Error adding assessments to group",
        });
    }
};

exports.removeAssessmentsFromGroup = async (req, res) => {
    try {
        const { groupId } = req.params;
        const { assessmentIds } = req.body;

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        if (!Array.isArray(assessmentIds) || assessmentIds.length === 0) {
            return res.status(400).json({
                success: false,
                message: "assessmentIds must be a non-empty array",
            });
        }

        const invalidId = assessmentIds.find(
            (id) => !mongoose.Types.ObjectId.isValid(id),
        );

        if (invalidId) {
            return res.status(400).json({
                success: false,
                message: `Invalid assessment id: ${invalidId}`,
            });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: req.user.id,
        });

        if (!group) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        await AGHAssessment.updateMany(
            {
                _id: { $in: assessmentIds },
                groupId: group._id,
            },
            {
                $unset: { groupId: "" },
            },
        );

        await GroupedAGHAssessment.findByIdAndUpdate(groupId, {
            $pull: { aghAssessments: { $in: assessmentIds } },
        });

        const updated = await GroupedAGHAssessment.findById(groupId).lean();

        return res.status(200).json({
            success: true,
            message: "Assessments removed from group",
            data: updated,
        });
    } catch (error) {
        console.error("removeAssessmentsFromGroup error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Error removing assessments from group",
        });
    }
};

exports.updateGroupOfAGHAssessment = async (req, res) => {
    try {
        const { groupId } = req.params;
        const { name } = req.body;

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Group name is required",
            });
        }

        const group = await GroupedAGHAssessment.findOneAndUpdate(
            {
                _id: groupId,
                admin: req.user.id,
            },
            {
                $set: { name: name.trim() },
            },
            {
                new: true,
            },
        );

        if (!group) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        return res.status(200).json({
            success: true,
            message: "Group updated successfully",
            data: group,
        });
    } catch (error) {
        console.error("updateGroupOfAGHAssessment error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Error updating group",
        });
    }
};

exports.deleteAssessmentFromGroup = async (req, res) => {
    try {
        const { groupId, assessmentId } = req.params;
        const adminId = req.user.id;

        if (!mongoose.Types.ObjectId.isValid(groupId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid group id",
            });
        }

        if (!mongoose.Types.ObjectId.isValid(assessmentId)) {
            return res.status(400).json({
                success: false,
                message: "Invalid assessment id",
            });
        }

        const group = await GroupedAGHAssessment.findOne({
            _id: groupId,
            admin: adminId,
        });

        if (!group) {
            return res.status(404).json({
                success: false,
                message: "Group not found",
            });
        }

        const assessment = await AGHAssessment.findOne({
            _id: assessmentId,
            admin: adminId,
            groupId,
        });

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found in this group",
            });
        }

        if (assessment.usersWhoAttempting?.length > 0) {
            const message =
                assessment.usersWhoAttempting.length === 1
                    ? "1 User is attempting test"
                    : `${assessment.usersWhoAttempting.length} Users are attempting test`;

            return res.status(400).json({
                success: false,
                message: `Can't delete now ${message}`,
            });
        }

        const assessmentObject = assessment.toObject();

        const results = await AGHAssessmentResult.find({
            scheduledAghAssessment: assessmentId,
        }).lean();

        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        await DeletedAGHAssessment.findOneAndUpdate(
            {
                assessmentId,
                admin: adminId,
            },
            {
                assessmentId,
                admin: adminId,
                assessment: assessmentObject,
                results,
                deletedAt: new Date(),
                expiresAt,
            },
            {
                upsert: true,
                new: true,
                setDefaultsOnInsert: true,
            },
        );

        const deleteResult = await AGHAssessmentResult.deleteMany({
            scheduledAghAssessment: assessmentId,
        });

        await GroupedAGHAssessment.findByIdAndUpdate(groupId, {
            $pull: {
                aghAssessments: assessmentId,
            },
        });

        await assessment.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Assessment deleted from group successfully",
            data: {
                groupId,
                assessmentId,
                resultDeleted: deleteResult.deletedCount,
                undoAvailableUntil: expiresAt,
            },
        });
    } catch (error) {
        console.error("deleteAssessmentFromGroup error:", error);

        return res.status(500).json({
            success: false,
            message: error.message || "Failed to delete assessment from group",
        });
    }
};
function getQuestionStatus(question) {
    if (!question) return "none";

    if (question.type === "mcq") {
        const mcq = question.mcqProblem || {};
        const hasAnswer = !!(mcq.userAnswer && mcq.userAnswer.trim());

        if (hasAnswer && mcq.markedAsPreview) return "partial"; // answered + marked
        if (hasAnswer) return "correct"; // answered (treat as done)
        if (mcq.markedAsPreview) return "skipped"; // marked, no answer
        return "none"; // untouched
    }

    if (question.type === "coding") {
        const code = question.codingProblem || {};

        if (code.submitted) {
            // If you store evaluation in submissionResult, you can refine here.
            // Example shape: { allPassed: true, passed: 3, total: 5 }
            const result = code.submissionResult || {};
            if (result.allPassed === true) return "correct";
            if (typeof result.passed === "number" && result.passed > 0)
                return "partial";
            if (result.allPassed === false) return "wrong";
            return "correct"; // submitted but no detailed result — treat as done
        }

        if (code.markedAsPreview) return "skipped";
        return "none";
    }

    return "none";
}

function buildSectionSummary(doc) {
    return doc.sections.map((section, idx) => {
        const questions = (section.questions || []).map((q) => ({
            type: q.type,
            status: getQuestionStatus(q),
        }));

        const attempted = questions.filter((q) => q.status !== "none").length;
        const total = questions.length;

        const isActive = !section.isCompleted && idx === doc.currentSectionIndex;

        let state = "pending";
        if (section.isCompleted) state = "completed";
        else if (isActive) state = "active";

        return {
            index: idx,
            name: section.name,
            isCompleted: !!section.isCompleted,
            isActive,
            state, // "completed" | "active" | "pending"
            attempted,
            total,
            questions,
        };
    });
}
const computeAnsweredCount = (doc) => {
    return (doc.sections || []).reduce((sum, section) => {
        return (
            sum +
            (section.questions || []).filter((q) => {
                if (q.type === "mcq") {
                    const ans = q.mcqProblem?.userAnswer;
                    return !!(ans && String(ans).trim());
                }
                if (q.type === "coding") {
                    return q.codingProblem?.submitted === true;
                }
                return false;
            }).length
        );
    }, 0);
};
const buildComparator = (sortBy) => {
    if (sortBy === "violations") {
        return (a, b) => (b.violationsDone || 0) - (a.violationsDone || 0);
    }
    if (sortBy === "recent") {
        return (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }
    // default → priority (sections completed → answered count → recent)
    return (a, b) => {
        const sectionDiff = (b.completedSections || 0) - (a.completedSections || 0);
        if (sectionDiff !== 0) return sectionDiff;

        const answeredDiff = (b._answeredCount || 0) - (a._answeredCount || 0);
        if (answeredDiff !== 0) return answeredDiff;

        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    };
};
exports.getLiveTracking = async (req, res) => {
    try {
        const { scheduledAssessmentId } = req.params;
        const {
            sortBy = "priority",
            page: pageRaw = "1",
            limit: limitRaw = "50",
        } = req.query;

        if (!scheduledAssessmentId) {
            return res.status(400).json({
                success: false,
                message: "scheduledAssessmentId is required",
            });
        }

        const assessment = await AGHAssessment.findById(scheduledAssessmentId)
            .select("scheduledForUsers usersWhoCompleted")
            .lean();

        // below users variable will use for junior college admin
        let userIds = [];

        // Parse pagination
        const page = Math.max(1, parseInt(pageRaw, 10) || 1);
        const isUnlimited = String(limitRaw).toLowerCase() === "all";
        const limit = isUnlimited
            ? Number.MAX_SAFE_INTEGER
            : Math.max(1, Math.min(parseInt(limitRaw, 10) || 50, 500));
        const skip = isUnlimited ? 0 : (page - 1) * limit;

        let payload = {
            scheduledAghAssessment: scheduledAssessmentId,
        };

        if (isJuniorCollegeAdmin(req)) {
            let authDepartments = getJuniorAdminAuthorizedDepartments(req);
            const users = await User.find({
                department: { $in: authDepartments },
                collegeName: req.user.collegeName,
            }).select("_id");

            userIds = users.map((d) => d._id);

            payload.user = { $in: userIds };
        }

        // Fetch all docs for this assessment (uses the
        // scheduledAghAssessment index — fast).
        const allDocs = await AGHOnProgressAssessment.find(payload)
            .populate("user", "firstName lastName email profileImage")
            .lean();

        const total = allDocs.length;

        let scheduledForUsers = assessment?.scheduledForUsers?.length,
            usersWhoCompleted = assessment?.usersWhoCompleted?.length;

        if (req.user.accountType === "JuniorCollegeAdmin") {
            let scheduledCount = 0,
                completedCount = 0;

            for (let x = 0; x < scheduledForUsers; x++) {
                if (
                    userIds.find(
                        (t) => t.toString() === assessment?.scheduledForUsers[x].toString(),
                    )
                ) {
                    scheduledCount++;
                }
            }

            for (let x = 0; x < usersWhoCompleted; x++) {
                if (
                    userIds.find(
                        (t) => t.toString() === assessment?.usersWhoCompleted[x].toString(),
                    )
                ) {
                    completedCount++;
                }
            }

            scheduledForUsers = scheduledCount;
            usersWhoCompleted = completedCount;
        }
        // Annotate with answered count (needed for the priority sort)
        const annotated = allDocs.map((doc) => ({
            ...doc,
            _answeredCount: computeAnsweredCount(doc),
        }));

        // Sort + paginate in-memory (cheap for 50–500 docs)
        annotated.sort(buildComparator(sortBy));
        const inProgressDocs = annotated.slice(skip, skip + limit);

        const now = Date.now();

        const students = inProgressDocs.map((doc) => {
            /* ---- marks + percentage ---- */
            const totalMarks = (doc.sectionMarks || []).reduce(
                (s, m) => s + (m.totalMarks || 0),
                0,
            );
            const obtainedMarks = (doc.sectionMarks || []).reduce(
                (s, m) => s + (m.obtainedMarks || 0),
                0,
            );
            const percentage =
                totalMarks > 0 ? Math.round((obtainedMarks / totalMarks) * 100) : 0;

            /* ---- elapsed time ---- */
            const startedAt = doc.testStartedAt
                ? new Date(doc.testStartedAt).getTime()
                : now;
            const elapsedMin = Math.max(0, Math.floor((now - startedAt) / 60000));

            /* ---- section summary ---- */
            const sections = buildSectionSummary(doc);

            /* ---- flat question grid for the cell view ---- */
            const cells = sections.flatMap((s) => s.questions.map((q) => q.status));

            /* ---- current section info ---- */
            const currentSection = sections[doc.currentSectionIndex] || null;

            return {
                userId: doc.user?._id,
                name:
                    `${doc.user?.firstName || ""} ${doc.user?.lastName || ""}`.trim() ||
                    "Unknown",
                email: doc.user?.email,
                profileImage: doc.user?.profileImage,

                percentage,
                obtainedMarks,
                totalMarks,
                time: `${elapsedMin} min`,
                elapsedMin,

                totalSections: sections.length,
                completedSections: doc.completedSections || 0,
                currentSectionIndex: doc.currentSectionIndex || 0,
                currentSectionName: currentSection?.name || null,
                currentQuestionIndex: doc.currentlyActiveQuestion?.questionIndex || 0,

                // Engagement metrics
                answeredCount: doc._answeredCount || 0,
                totalQuestions: (doc.sections || []).reduce(
                    (s, sec) => s + (sec.questions?.length || 0),
                    0,
                ),

                violationsDone: doc.violationsDone || 0,
                maxViolationsAllowed: doc.maxViolationsAllowed || 0,
                isAutoSubmitted: !!doc.isAutoSubmitted,

                sections,
                cells,
            };
        });

        return res.json({
            success: true,
            assessmentId: scheduledAssessmentId,
            lastUpdated: new Date().toISOString(),
            scheduledForUsers: scheduledForUsers,
            usersWhoCompleted: usersWhoCompleted,
            totalStudents: total,
            returnedCount: students.length, // returned in this response
            page,
            limit: isUnlimited ? "all" : limit,
            hasMore: isUnlimited ? false : skip + students.length < total,
            sortBy,
            students,
        });
    } catch (err) {
        console.error("[liveTracking] error:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch live tracking data",
            error: err.message,
        });
    }
};

exports.removeStudentFromAssessment = async (req, res) => {
    try {
        const { assessmentId, userIds } = req.body;

        const assessment = await AGHAssessment.findById(assessmentId).lean();

        let count = 0,
            resultantArray = [];
        // for (let x = 0; x < assessment.usersWhoNotCompleted.length ; x++) {
        //   let arr = [...assessment.usersWhoAttempting];

        //   const id = assessment.scheduledForUsers[x].toString();

        //   const ele = !arr.find((t) => t.toString() === id)
        //     ? true
        //     : false;

        //   if (ele) {
        //     resultantArray.push(assessment.scheduledForUsers[x]);
        //     count++;
        //   }
        // }

        console.log(resultantArray.length);

        const assessmentU = await AGHAssessment.findByIdAndUpdate(
            assessmentId,
            {
                $addToSet: {
                    scheduledForUsers: { $each: assessment.usersWhoCompleted },
                },
            },
            {
                returnDocument: "after",
            },
        );

        return res.status(200).json({ data: assessmentU });
    } catch (err) {
        console.log(err);
        return res.status(500).json({ message: err });
    }
};
