const express = require("express");
const router = express.Router();

const {
    listGlobalAssessments,
    listAdminCreatedAssessments,
    assignAssessmentToCollege,
    assignAndEditAssessment,
    getCollegeAssessmentControl,
    scheduleAGHAssessmentForCollege,
    getAGHSchedule,
    unassignAssessmentFromCollege,
} = require("../controllers/superadmin-assessments");

const { auth, isSuperAdmin } = require("../middlewares/auth");

router.get("/college/:adminId", auth, isSuperAdmin, getCollegeAssessmentControl);
router.get("/agh/get-schedule", auth, isSuperAdmin, getAGHSchedule);
router.post("/agh/schedule", auth, isSuperAdmin, scheduleAGHAssessmentForCollege);
router.get("/:type", auth, isSuperAdmin, listGlobalAssessments);
router.get("/:type/admin-created", auth, isSuperAdmin, listAdminCreatedAssessments);
router.post("/:type/assign", auth, isSuperAdmin, assignAssessmentToCollege);
router.post("/:type/unassign", auth, isSuperAdmin, unassignAssessmentFromCollege);
router.post("/:type/assign-edit", auth, isSuperAdmin, assignAndEditAssessment);

module.exports = router;