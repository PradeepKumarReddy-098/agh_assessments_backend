const mongoose = require("mongoose");
const moment = require("moment-timezone");
const Admin = require("../models/Admin");
// const AptitudeTests = require("../models/AptitudeTests");
// const AdminTests = require("../models/AptitudeTestsScheduled");
// const TechnicalTests = require("../models/TechnicalTests");
// const AdminTechnicalTest = require("../models/adminTechnicalTest");
const AGHAssessment = require("../models/agh-assessments/agh-assessments");
const CollegeBatches = require("../models/College-Batches");
const User = require("../models/User");

// Helpers
const getTypeConfig = (type) => {
    const configs = {
        // aptitude: {
        //   model: AptitudeTests,
        //   targetModel: AdminTests,
        //   adminField: "aptitudeTests",
        //   localAdminField: "listOfAptitudeTestsByAdmin",
        // },
        // technical: {
        //   model: TechnicalTests,
        //   targetModel: AdminTechnicalTest,
        //   adminField: "technicalTests",
        //   localAdminField: "listOfTechnicalTestsByAdmin",
        // },
        agh: {
            model: AGHAssessment,
            targetModel: AGHAssessment,
            adminField: "aghAssessments",
            localAdminField: "aghAssessments",
        },
    };
    return configs[type.toLowerCase()];
};

const getCollegeAdmin = async (adminId) => {
    const admin = await Admin.findById(adminId);
    if (!admin) throw new Error("College admin not found");
    return admin;
};

const clearAghScheduleState = (assessmentData) => {
    delete assessmentData.scheduledForUsers;
    delete assessmentData.usersWhoNotCompleted;
    delete assessmentData.usersWhoAttempting;
    delete assessmentData.usersWhoCompleted;
    delete assessmentData.usersWhoGotReattempt;
    delete assessmentData.isResultPublished;
    delete assessmentData.assignedAdmins;
    return assessmentData;
};

const getAghCreatedByRole = (accountType) =>
    accountType === "SuperAdmin" ? "superadmin" : "admin";

const getPaginationParams = (query) => {
    const page = Math.max(parseInt(query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(query.limit, 10) || 12, 1), 100);
    return { page, limit, skip: (page - 1) * limit };
};

const paginateArray = (items, page, limit) => {
    const total = items.length;
    const skip = (page - 1) * limit;
    return {
        data: items.slice(skip, skip + limit),
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
            hasNextPage: page * limit < total,
            hasPrevPage: page > 1,
        },
    };
};

const getCreatorMeta = (assessment) => {
    const admin = assessment.admin;
    const adminId = admin?._id || admin;

    return {
        creatorType:
            assessment?.createdBy === "superadmin" ? "superadmin" : "admin",
        creatorLabel: admin?.collegeName || "College Admin",
        creatorAdminId: adminId?.toString(),
    };
};

const attachCreatorMeta = (assessment) => ({
    ...assessment,
    ...getCreatorMeta(assessment),
});

const buildCreatorOptions = (assessments = []) => {
    const optionsMap = new Map();

    assessments.forEach((assessment) => {
        const meta = getCreatorMeta(assessment);
        if (!optionsMap.has(meta.creatorAdminId)) {
            optionsMap.set(meta.creatorAdminId, {
                value: meta.creatorAdminId,
                label: meta.creatorLabel,
                type: meta.creatorType,
            });
        }
    });

    return Array.from(optionsMap.values()).sort((a, b) => {
        if (a.value === "superadmin") return -1;
        if (b.value === "superadmin") return 1;
        return a.label.localeCompare(b.label);
    });
};

exports.getCollegeAssessmentControl = async (req, res) => {
    try {
        const { adminId } = req.params;
        const { type: requestedType, tab = "assigned", search = "" } = req.query;
        const { page, limit, skip } = getPaginationParams(req.query);
        const admin = await Admin.findById(adminId).lean();

        if (!admin) {
            return res
                .status(404)
                .json({ success: false, message: "Admin not found" });
        }

        const populateTests = async (list, type) => {
            if (!list || !Array.isArray(list)) return [];

            // Filter out duplicates to prevent React key warnings and UI repetition
            const uniqueIds = new Set();
            const uniqueList = list.filter((item) => {
                if (!item) return false;
                const idStr = (item.testId || item)?.toString();
                if (!idStr) return false;
                if (uniqueIds.has(idStr)) return false;
                uniqueIds.add(idStr);
                return true;
            });

            const results = await Promise.all(
                uniqueList.map(async (item) => {
                    try {
                        const id = item.testId || item;
                        if (!id) return null;

                        let test = null;
                        let isGlobal = false;
                        if (type === "aptitude") {
                            test = await AdminTests.findById(id).lean();
                            if (!test) {
                                test = await AptitudeTests.findById(id).lean();
                                if (test) isGlobal = true;
                            }
                        } else if (type === "technical") {
                            test = await AdminTechnicalTest.findById(id).lean();
                            if (!test) {
                                test = await TechnicalTests.findById(id).lean();
                                if (test) isGlobal = true;
                            }
                        } else if (type === "agh") {
                            test = await AGHAssessment.findById(id).lean();
                            // For AGH, if it has an 'admin' field, it's local. If not, it's global.
                            if (test && !test.admin) isGlobal = true;
                        }
                        return test ? { ...test, isGlobal } : null;
                    } catch (e) {
                        return null;
                    }
                }),
            );

            const filteredResults = results.filter((t) => t !== null);

            // Deduplicate by topic/name to handle "Assign & Edit" duplicates
            const seenTopics = new Set();
            return filteredResults.filter((test) => {
                const identifier = (test.topic || test.name || test._id.toString())
                    .toLowerCase()
                    .trim();
                if (seenTopics.has(identifier)) return false;
                seenTopics.add(identifier);
                return true;
            });
        };

        // AGH-only extraction: aptitude/technical models are not included in this backend.
        // const [allAptitude, allTechnical, allAgh] = await Promise.all([
        //     // For aptitude tests: show only college admin created tests, not superadmin global tests
        //     populateTests(admin.listOfAptitudeTestsByAdmin || [], "aptitude"),
        //     // For technical tests: show only college admin created tests, not superadmin global tests
        //     populateTests(admin.listOfTechnicalTestsByAdmin || [], "technical"),
        //     populateTests(admin.aghAssessments, "agh"),
        // ]);

        if (requestedType === "agh") {
            const payload = { admin: adminId };

            if (search) {
                payload.$or = [
                    { name: { $regex: search, $options: "i" } },
                    { assessmentType: { $regex: search, $options: "i" } },
                ];
            }

            const data = await AGHAssessment.find(payload)
                .limit(limit)
                .skip(skip)
                .sort({ createdAt: -1 })
                .lean();
            const totalCount = await AGHAssessment.countDocuments(payload);
            const pagination = {
                total: totalCount,
                page,
                limit,
                totalPages: Math.ceil(totalCount / limit),
                hasNextPage: page * limit < totalCount,
                hasPrevPage: page > 1,
            };

            return res.status(200).json({
                success: true,
                data: {
                    collegeName: admin.collegeName,
                    aptitude: [],
                    technical: [],
                    agh: data,
                    scheduledAptitude: [],
                    scheduledTechnical: [],
                    pagination,
                },
            });
        }

        const allAptitude = [];
        const allTechnical = [];
        const allAgh = [];

        // Helper to deduplicate populated lists by ID
        const deduplicatePopulated = (list) => {
            if (!list || !Array.isArray(list)) return [];
            const seen = new Set();
            return list.filter((item) => {
                const id = item?._id?.toString();
                if (!id || seen.has(id)) return false;
                seen.add(id);
                return true;
            });
        };

        // AGH-only extraction: scheduled aptitude/technical models are not included.
        // const adminPopulated = await Admin.findById(adminId)
        //     .populate("scheduledAptitudeTestsByAdmin")
        //     .populate("scheduledTechnicalTestsByAdmin")
        //     .lean();
        const adminPopulated = {
            scheduledAptitudeTestsByAdmin: [],
            scheduledTechnicalTestsByAdmin: [],
        };

        const aptitudePage =
            requestedType === "aptitude" && tab === "assigned"
                ? paginateArray(allAptitude, page, limit)
                : { data: allAptitude, pagination: null };
        const technicalPage =
            requestedType === "technical" && tab === "assigned"
                ? paginateArray(allTechnical, page, limit)
                : { data: allTechnical, pagination: null };
        const aghPage =
            requestedType === "agh" && tab === "assigned"
                ? paginateArray(allAgh, page, limit)
                : { data: allAgh, pagination: null };
        const scheduledAptitudePage =
            requestedType === "aptitude" && tab === "scheduled"
                ? paginateArray(
                    deduplicatePopulated(adminPopulated.scheduledAptitudeTestsByAdmin),
                    page,
                    limit,
                )
                : {
                    data: deduplicatePopulated(
                        adminPopulated.scheduledAptitudeTestsByAdmin,
                    ),
                    pagination: null,
                };
        const scheduledTechnicalPage =
            requestedType === "technical" && tab === "scheduled"
                ? paginateArray(
                    deduplicatePopulated(adminPopulated.scheduledTechnicalTestsByAdmin),
                    page,
                    limit,
                )
                : {
                    data: deduplicatePopulated(
                        adminPopulated.scheduledTechnicalTestsByAdmin,
                    ),
                    pagination: null,
                };

        const pagination =
            requestedType === "aptitude" && tab === "assigned"
                ? aptitudePage.pagination
                : requestedType === "technical" && tab === "assigned"
                    ? technicalPage.pagination
                    : requestedType === "agh" && tab === "assigned"
                        ? aghPage.pagination
                        : requestedType === "aptitude" && tab === "scheduled"
                            ? scheduledAptitudePage.pagination
                            : requestedType === "technical" && tab === "scheduled"
                                ? scheduledTechnicalPage.pagination
                                : null;

        res.status(200).json({
            success: true,
            data: {
                collegeName: admin.collegeName,
                aptitude: aptitudePage.data,
                technical: technicalPage.data,
                agh: aghPage.data,
                scheduledAptitude: scheduledAptitudePage.data,
                scheduledTechnical: scheduledTechnicalPage.data,
                pagination,
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.listGlobalAssessments = async (req, res) => {
    try {
        const { type } = req.params;
        const { adminId, search = "", creatorAdminId = "" } = req.query;
        const { page, limit, skip } = getPaginationParams(req.query);
        const config = getTypeConfig(type);

        if (!config) {
            return res.status(400).json({ success: false, message: "Invalid type" });
        }

        const baseQuery = {
            $or: [
                { topic: { $regex: search, $options: "i" } },
                { name: { $regex: search, $options: "i" } },
            ],
        };
        const query = { ...baseQuery };

        if (type.toLowerCase() === "agh") {
            if (creatorAdminId === "superadmin") {
                query.createdBy = "superadmin";
            } else if (mongoose.Types.ObjectId.isValid(creatorAdminId)) {
                query.admin = creatorAdminId;
            }
        }

        const fetchGlobalAssessments = async (targetQuery) => {
            if (
                type.toLowerCase() === "technical" ||
                type.toLowerCase() === "aptitude"
            ) {
                return [];
            }

            return config.model
                .find(targetQuery)
                .populate("admin", "collegeName firstName lastName accountType")
                .lean();
        };

        const fetchAdminCreatedAssessments = (targetQuery) =>
            config.targetModel
                .find(targetQuery)
                .populate("admin", "collegeName firstName lastName accountType")
                .lean();

        // Fetch from Global templates
        const shouldFetchGlobalTemplates =
            !creatorAdminId ||
            creatorAdminId === "superadmin" ||
            type.toLowerCase() === "agh";
        let globalTemplates = [];

        if (type.toLowerCase() === "agh") {
            globalTemplates = await config.model
                .find(query)
                .populate("admin", "collegeName firstName lastName accountType")
                .lean();
        }
        if (
            (type.toLowerCase() === "technical" ||
                type.toLowerCase() === "aptitude") &&
            mongoose.Types.ObjectId.isValid(creatorAdminId)
        ) {
            query.admin = creatorAdminId;
        }
        let adminCreated = [];

        if (
            type.toLowerCase() === "technical" ||
            type.toLowerCase() === "aptitude"
        ) {
            if (creatorAdminId !== "superadmin") {
                adminCreated = await config.targetModel
                    .find({
                        ...query,
                        admin: { $ne: adminId },
                    })
                    .populate("admin", "collegeName firstName lastName accountType")
                    .lean();
            }
        }

        let creatorOptionGlobalTemplates = [];

        if (type.toLowerCase() === "agh") {
            creatorOptionGlobalTemplates = await fetchGlobalAssessments(baseQuery);
        }
        let creatorOptionAdminCreated = [];
        if (config.model !== config.targetModel) {
            creatorOptionAdminCreated = await fetchAdminCreatedAssessments({
                ...baseQuery,
                admin: { $ne: adminId },
            });
        }

        // Merge, tag, and filter out any that are logically already assigned
        const allAssessments = [
            ...globalTemplates.map((t) => ({
                ...t,
                _id: t._id.toString(),
                isGlobal: type.toLowerCase() === "agh" ? !t.admin : true,
            })),
            ...adminCreated.map((t) => ({
                ...t,
                _id: t._id.toString(),
                isGlobal: false,
            })),
        ].map(attachCreatorMeta);

        const creatorOptions = buildCreatorOptions([
            ...creatorOptionGlobalTemplates.map((t) => ({
                ...t,
                _id: t._id.toString(),
                isGlobal: type.toLowerCase() === "agh" ? !t.admin : true,
            })),
            ...creatorOptionAdminCreated.map((t) => ({
                ...t,
                _id: t._id.toString(),
                isGlobal: false,
            })),
        ]);

        const total = allAssessments.length;
        res.status(200).json({
            success: true,
            data: allAssessments.slice(skip, skip + limit),
            creatorOptions,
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
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.listAdminCreatedAssessments = async (req, res) => {
    try {
        const { type } = req.params;
        const { adminId, search = "" } = req.query;
        const { page, limit, skip } = getPaginationParams(req.query);
        const config = getTypeConfig(type);

        if (!config || !config.targetModel) {
            return res.status(400).json({ success: false, message: "Invalid type" });
        }

        const query = {
            admin: adminId,
            $or: [
                { topic: { $regex: search, $options: "i" } },
                { name: { $regex: search, $options: "i" } },
            ],
        };

        const [assessments, total] = await Promise.all([
            config.targetModel.find(query).skip(skip).limit(limit),
            config.targetModel.countDocuments(query),
        ]);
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
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.assignAssessmentToCollege = async (req, res) => {
    try {
        const { type } = req.params;
        const { adminId, assessmentId } = req.body;
        const config = getTypeConfig(type);

        if (!config) {
            return res.status(400).json({ success: false, message: "Invalid type" });
        }

        if (type.toLowerCase() === "agh") {
            return res.status(400).json({
                success: false,
                message: "AGH assessments must be assigned through the assignment form",
            });
        }

        const admin = await getCollegeAdmin(adminId);

        // 1. Check if it's a Global Template
        let sourceAssessment = await config.model.findById(assessmentId).lean();
        let isGlobal = !!sourceAssessment;
        if (type.toLowerCase() === "agh" && sourceAssessment?.admin) {
            isGlobal = false;
        }
        console.log(
            `Assign Debug: type=${type}, id=${assessmentId}, Global lookup: ${isGlobal}`,
        );

        // 2. If not Global, check if it's an Admin-created test from another college
        if (!isGlobal && config.model !== config.targetModel) {
            sourceAssessment = await config.targetModel.findById(assessmentId).lean();
            console.log(`Assign Debug: TargetModel lookup: ${!!sourceAssessment}`);
        }

        if (!sourceAssessment) {
            console.log(
                `Assign Debug: Source assessment NOT FOUND for ID ${assessmentId}`,
            );
            return res
                .status(404)
                .json({ success: false, message: "Source assessment not found" });
        }

        if (isGlobal) {
            // For Global Templates, we just link them
            if (admin[config.adminField].includes(assessmentId)) {
                return res
                    .status(400)
                    .json({ success: false, message: "Already assigned" });
            }
            admin[config.adminField].addToSet(assessmentId);
            await admin.save();
        } else {
            // For Admin-created tests, we MUST copy them to the target admin's local list
            const assessmentData = { ...sourceAssessment };
            delete assessmentData._id;
            delete assessmentData.createdAt;
            delete assessmentData.updatedAt;
            assessmentData.admin = admin._id;

            if (type.toLowerCase() === "agh") {
                clearAghScheduleState(assessmentData);
            }

            const newAssessment = await config.targetModel.create(assessmentData);

            admin[config.localAdminField].addToSet(newAssessment._id);
            await admin.save();
        }

        res.status(200).json({ success: true, message: "Assigned successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.unassignAssessmentFromCollege = async (req, res) => {
    try {
        const { type } = req.params;
        const { adminId, assessmentId } = req.body;
        const config = getTypeConfig(type);

        if (!config) {
            return res.status(400).json({ success: false, message: "Invalid type" });
        }

        const admin = await getCollegeAdmin(adminId);

        // Remove from assigned list
        if (admin[config.adminField]) {
            admin[config.adminField] = admin[config.adminField].filter(
                (id) => id?.toString() !== assessmentId,
            );
        }

        const adminField2 =
            config.localAdminField !== config.adminField
                ? config.localAdminField
                : "";

        if (adminField2 && admin[adminField2]) {
            admin[adminField2] = admin[adminField2].filter(
                (id) => id?.toString() !== assessmentId,
            );
        }

        await admin.save();

        res.status(200).json({ success: true, message: "Unassigned successfully" });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.assignAndEditAssessment = async (req, res) => {
    try {
        const { type } = req.params;
        console.log("AssignAndEdit Full Body:", JSON.stringify(req.body, null, 2));
        const { adminId, assessmentId, sourceAssessmentId, overrides } = req.body;
        const targetAssessmentId = assessmentId || sourceAssessmentId;
        console.log(
            `AssignAndEdit Debug: type=${type}, adminId=${adminId}, targetAssessmentId=${targetAssessmentId}`,
        );

        const config = getTypeConfig(type);

        if (!config) {
            console.log(`AssignAndEdit Debug: Invalid type ${type}`);
            return res.status(400).json({ success: false, message: "Invalid type" });
        }

        const admin = await getCollegeAdmin(adminId);

        // 1. Check if it's a Global Template
        let sourceAssessment = await config.model
            .findById(targetAssessmentId)
            .lean();
        console.log(
            `AssignAndEdit Debug: Global lookup for ${config.model.modelName} result: ${!!sourceAssessment}`,
        );

        // 2. If not Global, check if it's an Admin-created test
        if (!sourceAssessment && config.model !== config.targetModel) {
            sourceAssessment = await config.targetModel
                .findById(targetAssessmentId)
                .lean();
            console.log(
                `AssignAndEdit Debug: TargetModel lookup for ${config.targetModel.modelName} result: ${!!sourceAssessment}`,
            );
        }

        if (!sourceAssessment) {
            console.log(
                `AssignAndEdit Debug: Source assessment NOT FOUND for ID ${targetAssessmentId}`,
            );
            return res
                .status(404)
                .json({ success: false, message: "Source assessment not found" });
        }

        // Mapping for different field names between global and admin-scoped models
        const fieldMapping = {
            totalquestions: "totalQuestions",
            markforquestion: "markforquestion",
            totalcodingquestions: "totalCodingQuestions",
            markforcodingquestion: "markforcodingquestion",
            duration: "duration",
            negativemark: "negativeMark",
            showpercentage: "showPercentage",
            storetestresults: "storeTestResults",
        };

        const assessmentData = { ...sourceAssessment };
        delete assessmentData._id;
        delete assessmentData.createdAt;
        delete assessmentData.updatedAt;
        delete assessmentData.admin;
        if (type.toLowerCase() === "agh") {
            clearAghScheduleState(assessmentData);
        }

        let finalData;

        if (type.toLowerCase() === "agh") {
            finalData = { ...assessmentData, ...overrides };
        } else {
            finalData = { ...assessmentData, ...overrides };

            Object.keys(fieldMapping).forEach((key) => {
                if (overrides[key] !== undefined) {
                    finalData[fieldMapping[key]] = overrides[key];
                }
            });

            const mcqMark =
                (finalData.totalQuestions || 0) * (finalData.markforquestion || 0);
            const codingMark =
                (finalData.totalCodingQuestions || 0) *
                (finalData.markforcodingquestion || 0);
            finalData.totalMark = mcqMark + codingMark;
        }

        const newAssessment = await config.targetModel.create({
            ...finalData,
            admin: admin._id,
            ...(type.toLowerCase() === "agh"
                ? { createdBy: getAghCreatedByRole(req?.user?.accountType) }
                : {}),
        });

        // If the source assessment was already assigned to this admin, replace it with the new one
        // to prevent having both the global and local versions in the list.
        if (admin[config.adminField]) {
            admin[config.adminField] = admin[config.adminField].filter(
                (id) => id?.toString() !== targetAssessmentId,
            );
        }

        if (
            config.localAdminField !== config.adminField &&
            admin[config.localAdminField]
        ) {
            admin[config.localAdminField] = admin[config.localAdminField].filter(
                (id) => id?.toString() !== targetAssessmentId,
            );
        }

        admin[config.localAdminField].addToSet(newAssessment._id);

        await admin.save();

        return res.status(201).json({
            success: true,
            message: "Assessment assigned and updated successfully",
            data: newAssessment,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.getAGHSchedule = async (req, res) => {
    try {
        const { testId } = req.query;

        if (!testId || !mongoose.Types.ObjectId.isValid(testId)) {
            return res.status(400).json({
                success: false,
                message: "Valid assessment id is required",
            });
        }

        const assessment = await AGHAssessment.findById(testId).lean();

        if (!assessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        const start = assessment.startDateTime
            ? moment(assessment.startDateTime).tz("Asia/Kolkata")
            : null;
        const end = assessment.endDateTime
            ? moment(assessment.endDateTime).tz("Asia/Kolkata")
            : null;

        res.status(200).json({
            success: true,
            getAllAptitudeTests: {
                ...assessment,
                startDate: start ? start.format("YYYY-MM-DD") : "",
                startTime: start ? start.format("HH:mm") : "",
                endDate: end ? end.format("YYYY-MM-DD") : "",
                endTime: end ? end.format("HH:mm") : "",
            },
            getTest: {
                ...assessment,
                startDate: start ? start.format("YYYY-MM-DD") : "",
                startTime: start ? start.format("HH:mm") : "",
                endDate: end ? end.format("YYYY-MM-DD") : "",
                endTime: end ? end.format("HH:mm") : "",
            },
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};

exports.scheduleAGHAssessmentForCollege = async (req, res) => {
    try {
        const { data = {}, testId, assessmentId, adminId } = req.body;
        const targetAdminId = adminId || data.adminId || req.user.id;
        const targetAssessmentId = testId || assessmentId;
        const choice = data.choice || data.selectionMode;

        if (!targetAssessmentId || !targetAdminId) {
            return res.status(400).json({
                success: false,
                message: "Assessment and college admin are required",
            });
        }

        const admin = await getCollegeAdmin(targetAdminId);
        const sourceAssessment =
            await AGHAssessment.findById(targetAssessmentId).lean();

        if (!sourceAssessment) {
            return res.status(404).json({
                success: false,
                message: "Assessment not found",
            });
        }

        const startDateTime = data.startDateTime
            ? moment.tz(data.startDateTime, "Asia/Kolkata")
            : moment.tz(
                `${data.startdate} ${data.starttime}`,
                "YYYY-MM-DD HH:mm",
                "Asia/Kolkata",
            );
        const endDateTime = data.endDateTime
            ? moment.tz(data.endDateTime, "Asia/Kolkata")
            : moment.tz(
                `${data.enddate} ${data.endtime}`,
                "YYYY-MM-DD HH:mm",
                "Asia/Kolkata",
            );

        if (!startDateTime.isValid() || !endDateTime.isValid()) {
            return res.status(400).json({
                success: false,
                message: "Valid start and end date/time are required",
            });
        }

        if (!endDateTime.isAfter(startDateTime)) {
            return res.status(400).json({
                success: false,
                message: "End date & time must be after start date & time",
            });
        }

        let scheduledUsers = [];
        if (choice === "department") {
            if (!data.departments || !data.departments.length) {
                return res.status(400).json({
                    success: false,
                    message: "Departments are required",
                });
            }

            scheduledUsers = await User.find({
                collegeName: admin.collegeName,
                department: { $in: data.departments },
                ugOrPg: data.ugorpg,
                year: data.year,
            })
                .select("_id")
                .lean();
        } else if (choice === "batches") {
            if (!data.batches || !data.batches.length) {
                return res.status(400).json({
                    success: false,
                    message: "Batches are required",
                });
            }

            const batches = await CollegeBatches.find({
                _id: { $in: data.batches },
                collegeDetails: targetAdminId,
            })
                .select("UserDetails")
                .lean();

            const uniqueStudentIds = [
                ...new Set(
                    batches.flatMap((batch) => batch.UserDetails || []).map(String),
                ),
            ];

            scheduledUsers = await User.find({
                _id: { $in: uniqueStudentIds },
            })
                .select("_id")
                .lean();
        } else if (sourceAssessment.scheduledForUsers?.length) {
            scheduledUsers = sourceAssessment.scheduledForUsers.map((_id) => ({
                _id,
            }));
        }

        if (!scheduledUsers.length) {
            return res.status(404).json({
                success: false,
                message: "No students found matching the criteria",
            });
        }

        const scheduledUserIds = scheduledUsers.map((user) => user._id);
        const userSet = new Set(scheduledUserIds.map(String));
        const completedUsers = (sourceAssessment.usersWhoCompleted || []).filter(
            (id) => userSet.has(id.toString()),
        );
        const attemptingUsers = (sourceAssessment.usersWhoAttempting || []).filter(
            (id) => userSet.has(id.toString()),
        );
        const notCompletedUsers = scheduledUserIds.filter((id) => {
            const idString = id.toString();
            return (
                !completedUsers.some(
                    (completedId) => completedId.toString() === idString,
                ) &&
                !attemptingUsers.some(
                    (attemptingId) => attemptingId.toString() === idString,
                )
            );
        });

        const scheduleFields = {
            admin: admin._id,
            startDateTime: startDateTime.toDate(),
            endDateTime: endDateTime.toDate(),
            duration: Number(data.duration || sourceAssessment.duration),
            timerRunType:
                data.timerRunType?.value ||
                data.timerRunType ||
                sourceAssessment.timerRunType ||
                "Assessment",
            maxViolationsAllowed:
                data.maxViolationsAllowed ?? sourceAssessment.maxViolationsAllowed,
            scheduledForUsers: scheduledUserIds,
            usersWhoNotCompleted: notCompletedUsers,
            usersWhoAttempting: attemptingUsers,
            usersWhoCompleted: completedUsers,
        };

        const shouldUpdateExisting =
            sourceAssessment.admin?.toString() === admin._id.toString();

        let scheduledAssessment;
        if (shouldUpdateExisting) {
            scheduledAssessment = await AGHAssessment.findByIdAndUpdate(
                sourceAssessment._id,
                scheduleFields,
                { new: true, runValidators: true },
            );
        } else {
            const assessmentData = { ...sourceAssessment };
            delete assessmentData._id;
            delete assessmentData.createdAt;
            delete assessmentData.updatedAt;

            scheduledAssessment = await AGHAssessment.create({
                ...assessmentData,
                ...scheduleFields,
                createdBy: getAghCreatedByRole(req?.user?.accountType),
            });

            await Admin.findByIdAndUpdate(admin._id, {
                $addToSet: { aghAssessments: scheduledAssessment._id },
            });
        }

        res.status(200).json({
            success: true,
            data: scheduledAssessment,
            message: `Assessment scheduled successfully for ${scheduledUsers.length} students`,
        });
    } catch (error) {
        res.status(500).json({ success: false, message: error.message });
    }
};
