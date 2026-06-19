const express = require("express");
const router = express.Router();

const {
    createAssessment,
    getAllAssessments,
    getAssessmentById,
    updateAssessment,
    deleteAssessment,
    undoDeleteAssessment,
    getAllAssessmentsOfAnAdmin,
    getScheduledAssessments,
    getNotAttendedAssessments,
    getCompletedAssessments,
    getStudentsResultOverivewListByTest,
    deleteAghAssessmentResultOfUser,
    getAssessmentByIdForUser,
    startAGHAssessment,
    fetchOnProgressAGHAssessment,
    autoSaveAssessment,
    autosaveProgressOfAghAssessment,
    updateSelectedLanguageOfAghAssessment,
    saveCompilationResultOfAghAssessment,
    saveSubmissionResultOfAghAssessment,
    toggleMarkAsPreviewOfAghAssessment,
    updateActiveQuestionOfAghAssessment,
    submitAGHAssessment,
    getAGHAssessmentResultById,
    trackViolationOfAghAssessment,
    updateStudentsList,
    getNotSelectedStudents,
    exportStudentsExcel,
    changeResultStatus,
    submitSection,
    createGroupOfAGHAssessments,
    getGroupOfAGHAssessments,
    addAssessmentsToGroup,
    removeAssessmentsFromGroup,
    updateGroupOfAGHAssessment,
    deleteAssessmentFromGroup,
    getGroupAssessmentCompletedResults,
    getGroupAssessmentProgressDistribution,
    getGroupAssessmentSectionPerformance,
    getGroupAssessmentUserBucketResults,
    getLiveTracking,
    exportGroupAssessmentCombinedResult,
    getGroupAssessmentStats,
    exportGroupAssessmentUserList,
    updateAssessmentEndDateTime,
} = require("../controllers/agh-assessments");

const {
    auth,
    isAdmin,
    isAdminorisSuperadmin,
    isSuperAdmin,
    isUser,
    isAdminOrIsJuniorCollegeAdmin,
    authorizeRoles,
} = require("../middlewares/auth");

// ─── Admin Routes ─────────────────────────────────────────────────────────────

router.post(
    "/admin/assessments",
    auth,
    authorizeRoles("Admin", "SuperAdmin"),
    createAssessment,
);

// ─── Group routes (static, before /:id) ──────────────────────────────────────
router.post(
    "/admin/assessments/group",
    auth,
    isAdmin,
    createGroupOfAGHAssessments,
);

router.get(
    "/admin/assessments/group/:groupId/export",
    auth,
    isAdmin,
    exportGroupAssessmentCombinedResult,
);

router.get(
    "/admin/assessments/group/:groupId/stats",
    auth,
    isAdmin,
    getGroupAssessmentStats,
);

router.get(
    "/admin/assessments/group/:groupId/users/export",
    auth,
    isAdmin,
    exportGroupAssessmentUserList,
);

router.get(
    "/admin/assessments/group/:groupId",
    auth,
    isAdmin,
    getGroupOfAGHAssessments,
);
router.patch(
    "/admin/assessments/group/:groupId/add",
    auth,
    isAdmin,
    addAssessmentsToGroup,
);
router.patch(
    "/admin/assessments/group/:groupId/remove",
    auth,
    isAdmin,
    removeAssessmentsFromGroup,
);
router.patch(
    "/admin/assessments/group/:groupId",
    auth,
    isAdmin,
    updateGroupOfAGHAssessment,
);
router.get(
    "/admin/assessments/group/:groupId/results/completed",
    auth,
    isAdmin,
    getGroupAssessmentCompletedResults,
);

router.get(
    "/admin/assessments/group/:groupId/results/distribution",
    auth,
    isAdmin,
    getGroupAssessmentProgressDistribution,
);

router.get(
    "/admin/assessments/group/:groupId/results/sections",
    auth,
    isAdmin,
    getGroupAssessmentSectionPerformance,
);

router.get(
    "/admin/assessments/group/:groupId/results/users",
    auth,
    isAdmin,
    getGroupAssessmentUserBucketResults,
);

router.delete(
    "/admin/assessments/group/:groupId/assessments/:assessmentId",
    auth,
    isAdmin,
    deleteAssessmentFromGroup,
);

router.get(
    "/admin/assessments",
    auth,
    authorizeRoles("Admin", "SuperAdmin", "JuniorCollegeAdmin"),
    getAllAssessmentsOfAnAdmin,
);
router.get(
    "/admin/assessments/:id",
    auth,
    authorizeRoles("Admin", "SuperAdmin", "JuniorCollegeAdmin"),
    getAssessmentById,
);
router.put(
    "/admin/assessments/:id",
    auth,
    isAdminorisSuperadmin,
    updateAssessment,
);

router.patch(
    "/admin/assessments/:id/end-date-time",
    auth,
    isAdminorisSuperadmin,
    updateAssessmentEndDateTime,
);

// ✅ Static admin routes BEFORE dynamic /:id routes
router.get(
    "/admin/assessments/:id/results",
    auth,
    authorizeRoles("Admin", "SuperAdmin", "JuniorCollegeAdmin"),
    getStudentsResultOverivewListByTest,
);
router.get(
    "/admin/assessments/:id/download-students-list",
    auth,
    authorizeRoles("Admin", "SuperAdmin", "JuniorCollegeAdmin"),
    exportStudentsExcel,
);
router.get(
    "/admin/assessments/:id/not-selected-students",
    auth,
    isAdmin,
    getNotSelectedStudents,
);

router.patch(
    "/admin/assessments/:id/change-result-status",
    auth,
    isAdmin,
    changeResultStatus,
);
router.patch(
    "/admin/assessments/:id/add-extra-students",
    auth,
    isAdmin,
    updateStudentsList,
);
router.put(
    "/admin/assessments/:id/delete-student-result",
    auth,
    isAdmin,
    deleteAghAssessmentResultOfUser,
);
router.post(
    "/admin/assessments/:id/undo-delete",
    auth,
    isAdmin,
    undoDeleteAssessment,
);
router.delete(
    "/admin/assessments/:id",
    auth,
    isAdminorisSuperadmin,
    deleteAssessment,
);

// ─── User Routes ──────────────────────────────────────────────────────────────

// ✅ All static routes FIRST
router.get(
    "/user/assessments/scheduled",
    auth,
    isUser,
    getScheduledAssessments,
);
router.get(
    "/user/assessments/not-attended",
    auth,
    isUser,
    getNotAttendedAssessments,
);
router.get(
    "/user/assessments/completed",
    auth,
    isUser,
    getCompletedAssessments,
);
router.get(
    "/user/assessments/on-progress",
    auth,
    isUser,
    fetchOnProgressAGHAssessment,
);
router.get(
    "/user/assessments/results/:resultId",
    auth,
    isUser,
    getAGHAssessmentResultById,
);

router.post("/user/assessments/start", auth, isUser, startAGHAssessment);
router.post("/user/assessments/submit", auth, isUser, submitAGHAssessment);
router.post("/user/assessments/submit-section", auth, isUser, submitSection);
router.get(
    "/getLiveTracking/:scheduledAssessmentId",
    auth,
    isAdminOrIsJuniorCollegeAdmin,
    getLiveTracking,
);
// ✅ Dynamic routes AFTER static routes
router.get(
    "/user/assessments/:id/instructions",
    auth,
    isUser,
    getAssessmentByIdForUser,
);

router.put(
    "/user/assessments/:attemptId/autosave",
    auth,
    isUser,
    autoSaveAssessment,
);
router.patch(
    "/user/assessments/:attemptId/autosave-progress",
    auth,
    isUser,
    autosaveProgressOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/coding-language",
    auth,
    isUser,
    updateSelectedLanguageOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/coding-compilation",
    auth,
    isUser,
    saveCompilationResultOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/coding-submission",
    auth,
    isUser,
    saveSubmissionResultOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/toggle-review",
    auth,
    isUser,
    toggleMarkAsPreviewOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/active-question",
    auth,
    isUser,
    updateActiveQuestionOfAghAssessment,
);
router.patch(
    "/user/assessments/:attemptId/track-violation",
    auth,
    isUser,
    trackViolationOfAghAssessment,
);

module.exports = router;
