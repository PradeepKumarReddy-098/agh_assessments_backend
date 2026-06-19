const express = require("express");
const router = express.Router();
const rateLimit = require("express-rate-limit");
const submitLimiter = rateLimit({
    windowMs: 60 * 60 * 1000, // 1 minute
    max: 1000, // 20 requests per minute
    message: "Too many requests, please slow down.",
});

const { SuperAdminLogin, AdminLogin, UserLogin, validateSession, juniorCollegeAdminLogin, SendOtp, otpValidation, getAllAdminRequests, getAllCourseAccessForSpecificAdmin } = require('../controllers/auth')
const { getStudents } = require("../controllers/user");
const { auth, isUser, isAdminorisSuperadmin, isSuperAdmin } = require("../middlewares/auth");

router.post("/superadminLogin", SuperAdminLogin, SendOtp);
router.post("/adminLogin", AdminLogin, SendOtp);
router.post("/userLogin", UserLogin);
router.get("/validate-session", auth, isUser, validateSession);
router.post("/junior_college_admin/login", juniorCollegeAdminLogin);
router.post("/otpvalidation", otpValidation);
router.post("/sendotp", SendOtp);
router.get("/students", auth, isAdminorisSuperadmin, getStudents);
router.get("/getalladminrequests", auth, isSuperAdmin, getAllAdminRequests);
router.get(
  "/getAllCourseAccessForSpecificAdmin",
  auth,
  isSuperAdmin,
  getAllCourseAccessForSpecificAdmin,
);


module.exports = router;
