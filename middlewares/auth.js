const jwt = require("jsonwebtoken");
const dayjs = require("dayjs");
const User = require("../models/User");
const Admin = require("../models/Admin");
const SuperAdmin = require("../models/SuperAdmin");
const JuniorCollegeAdmin = require("../models/Junior_College_Admin");
const SuperAdminJunior = require("../models/SuperAdminJunior");
require("dotenv").config();

exports.auth = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        const token = authHeader?.startsWith("Bearer ")
            ? authHeader.split(" ")[1]
            : req.cookies?.token || req.body?.token;

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Token is missing",
            });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch (error) {
            return res.status(401).json({
                success: false,
                message: "Unauthorized to access",
            });
        }

        let user = null;

        switch (decoded.accountType) {
            case "User":
                user = await User.findById(decoded.id).select("sessionId accountType");
                break;
            case "Admin":
                user = await Admin.findById(decoded.id).select("accountType");
                break;
            case "SuperAdmin":
                user = await SuperAdmin.findById(decoded.id).select("accountType");
                break;
            case "JuniorCollegeAdmin":
                user = await JuniorCollegeAdmin.findById(decoded.id).select(
                    "accountType",
                );
                break;
            case "SuperAdminJunior":
                user = await SuperAdminJunior.findById(decoded.id).select(
                    "accountType",
                );
                break;
            default:
                return res.status(401).json({
                    success: false,
                    message: "Unauthorized to access",
                });
        }

        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found",
            });
        }

        if (
            decoded.accountType === "User" &&
            user.sessionId !== decoded.sessionId
        ) {
            return res.status(401).json({
                success: false,
                message: "Session expired. Logged in from another device.",
                sessionExpired: true,
            });
        }

        req.user = decoded;
        next();
    } catch (err) {
        console.error("Auth Middleware Error:", err);
        return res.status(500).json({
            success: false,
            message: "Sorry something went wrong while validating the token",
        });
    }
};

exports.isSuperAdmin = async (req, res, next) => {
    try {
        if (req.user.accountType !== "SuperAdmin") {
            return res.status(400).json({
                success: false,
                message: "This is the protected route for SuperAdmin only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};
exports.isAdmin = async (req, res, next) => {
    try {
        if (req.user.accountType !== "Admin") {
            return res.status(400).json({
                success: false,
                message: "This is the protected route for Admin only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};

exports.isAdminOrIsJuniorCollegeAdmin = async (req, res, next) => {
    try {
        if (
            req.user.accountType !== "Admin" &&
            req.user.accountType !== "JuniorCollegeAdmin" &&
            req.user.accountType !== "SuperAdmin"
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "This is the protected route for Admin or Junior College Admin only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};

exports.isAdminOrIsJuniorCollegeAdminOrISSuperAdmin = async (req, res, next) => {
    try {
        if (
            req.user.accountType !== "Admin" &&
            req.user.accountType !== "JuniorCollegeAdmin" && req.user.accountType !== "SuperAdmin"
        ) {
            return res.status(400).json({
                success: false,
                message:
                    "This is the protected route for Admin or Junior College Admin only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};


exports.isAdminorisSuperadmin = async (req, res, next) => {
    try {
        if (req.user.accountType === "User") {
            return res.status(400).json({
                success: false,
                message: "This is the protected route for Admin only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};
exports.isUser = async (req, res, next) => {
    try {
        if (req.user.accountType !== "User") {
            return res.status(400).json({
                success: false,
                message: "This is the protected route for User only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};
exports.isSuperAdminJunior = async (req, res, next) => {
    try {
        if (req.user.accountType !== "SuperAdminJunior") {
            return res.status(400).json({
                success: false,
                message: "This is the protected route for SuperAdmin Junior only",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};

exports.isSuperAdminOrIsSuperAdminJunior = async (req, res, next) => {
    try {
        if (
            req.user.accountType !== "SuperAdminJunior" &&
            req.user.accountType !== "SuperAdmin"
        ) {
            return res.status(400).json({
                success: false,
                message: "You are not authorized to access this route",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};

// below middleware allow super admin , super-admin-junior and college admin to update/edit question details.
const ALLOWED_ROLES = ["SuperAdminJunior", "SuperAdmin", "Admin"];
exports.haveAllowedRole = async (req, res, next) => {
    try {
        if (!ALLOWED_ROLES.includes(req?.user?.accountType)) {
            return res.status(400).json({
                success: false,
                message: "You are not authorized to access this route",
            });
        }
        next();
    } catch (e) {
        return res.status(500).json({
            success: false,
            message: "User cannot be verified something went wrong",
        });
    }
};

exports.checkValidity = async (req, res, next) => {
    try {
        const user = req?.user;
        // If validity expired
        if (dayjs().isAfter(user.validity)) {
            return res.status(403).json({
                success: false,
                message:
                    "Your account validity has expired. Please contact admin to extend access.",
            });
        }
        next();
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Something went wrong while checking validity",
            err: err.message,
        });
    }
};

exports.normalizeEmail = (req, res, next) => {
    if (req?.body?.email) {
        req.body.email = req.body.email.trim().toLowerCase();
    }
    if (req?.query?.email) {
        req.query.email = req.query.email.trim().toLowerCase();
    }
    next();
};

exports.authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {
        const user = req.user;

        // 🔒 Not logged in / token missing
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        // 🚫 Not authorized
        if (!allowedRoles.includes(user.accountType)) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access this route",
            });
        }

        next();
    };
};
