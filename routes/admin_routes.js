const express = require("express");
const router = express.Router();

const {
    auth,
    isAdminOrIsJuniorCollegeAdmin,
} = require("../middlewares/auth");

const {
    getAGHAssessmentsList,
    aghAssessmentdepartmentWiseSuccessrate,
    getCurrentlyRunningTestType,
} = require("../controllers/admin");

router.get(
    "/dashboard/agh-tests",
    auth,
    isAdminOrIsJuniorCollegeAdmin,
    getAGHAssessmentsList,
);

router.get(
    "/dashboard/aghAssessmentDepartmentSuccessRate",
    auth,
    isAdminOrIsJuniorCollegeAdmin,
    aghAssessmentdepartmentWiseSuccessrate,
);

router.get(
    "/dashboard/know-live-test-type",
    auth,
    isAdminOrIsJuniorCollegeAdmin,
    getCurrentlyRunningTestType,
);

module.exports = router;