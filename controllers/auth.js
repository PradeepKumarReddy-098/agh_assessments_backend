const dayjs = require("dayjs");
const { UAParser } = require("ua-parser-js");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcrypt");
const { v4: uuidv4 } = require("uuid");
const SuperAdmin = require("../models/SuperAdmin");
const Admin = require("../models/Admin");
const User = require("../models/User");
const JuniorCollegeAdmin = require("../models/Junior_College_Admin");
const CourseProvider = require("../models/CourseProvider");
const OTP = require("../models/OTP");
const otpGenerator = require("otp-generator");
const mailSender = require("../utils/mailSender");
const emailVerificationTemplate = require("../mail/emailVerificationTemplate");
const LIMIT = 30

exports.SuperAdminLogin = async (req, res, next) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields",
            });
        }

        const user = await SuperAdmin.findOne({ email: email.trim() });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Account not found",
            });
        }

        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(400).json({
                success: false,
                message: "password is incorrect.",
            });
        }

        next();
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.AdminLogin = async (req, res, next) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields",
            });
        }

        const user = await Admin.findOne({ email });
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Account not found",
            });
        }

        if (!user.active) {
            return res.status(400).json({
                success: false,
                message: "Please wait till account verification",
            });
        }

        let isMatched = await bcrypt.compare(password, user.password);

        if (!isMatched) {
            return res.status(400).json({
                success: false,
                message: "Password is incorrect",
            });
        }
        next();
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.UserLogin = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields",
            });
        }

        const user = await User.findOne({ email });

        if (!user) {
            return res.status(404).json({
                success: false,
                message: "Account not found",
            });
        }

        if (dayjs().isAfter(user?.validity)) {
            return res.status(400).json({
                success: false,
                message: "Your account has expired. Contact your admin.",
            });
        }

        if (!user.active) {
            return res.status(400).json({
                success: false,
                message: "Please wait till account verification",
            });
        }

        const isMatched = await bcrypt.compare(password, user.password);

        if (!isMatched) {
            return res.status(400).json({
                success: false,
                message: "Password is incorrect",
            });
        }

        // const rawIp = getClientIp(req);
        // const normalizedIp = rawIp?.replace("::ffff:", "").trim() || "";

        const userAgent = req.headers["user-agent"];
        const parser = new UAParser(userAgent);
        const os = parser.getOS().name || "Unknown OS";
        const deviceType = parser.getDevice().type || "Desktop";
        const device = `${os} (${deviceType})`;

        // const loginHistoryEntry = await LoginHistory.create({
        //     user: user._id,
        //     device,
        //     loginType: "PASSWORD",
        //     ipAddress: normalizedIp || "Unknown",
        //     location: {
        //         city: "",
        //         country: "",
        //         state: "",
        //         district: "",
        //         formattedAddress: "",
        //     },
        //     coordinates: {
        //         lat: null,
        //         long: null,
        //     },
        //     locationAccessGranted: false,
        // });

        const collegeName = user.collegeName;
        const adminDetails = await Admin.findOne({ collegeName: collegeName });

        // ✅ Handle case where admin details might not exist
        if (!adminDetails) {
            return res.status(404).json({
                success: false,
                message: "Admin configuration not found for your college",
            });
        }

        // ✅ Extract values from adminDetails
        const totalTabSwitches = adminDetails.totalTabSwitches || 2;
        const languages = adminDetails.languages || [];

        // STEP 1: Generate NEW sessionId
        const sessionId = uuidv4();

        // STEP 2: SAVE sessionId in DB (invalidate old sessions)
        user.sessionId = sessionId;
        user.loginTime = new Date();

        await user.save();

        const tokenPayload = {
            email: user.email,
            id: user._id,
            accountType: "User",
            collegeName: user.collegeName,
            validity: user.validity,
            tabSwitchesAllowed: totalTabSwitches,
            languages,
            sessionId,
        };

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
            expiresIn: "24h",
        });

        const refreshToken = jwt.sign(
            {
                id: user._id,
            },
            process.env.REFRESH_TOKEN_SECRET,
            {
                expiresIn: "7d",
            },
        );
        const userResponse = user.toObject();
        // ✅ Fixed: Use the extracted variables
        userResponse.tabSwitchesAllowed = totalTabSwitches; // ✅ Changed from 'totalTabSwitches' to 'tabSwitchesAllowed'
        userResponse.languages = languages;
        userResponse.password = undefined;
        // console.log("=>(The user languages:)<=", userResponse.languages);
        return res
            .cookie("token", token, {
                expires: new Date(Date.now() + 86400000),
                httpOnly: true,
            })
            .status(200)
            .json({
                success: true,
                message: "Login successful",
                token,
                refreshToken,
                user: userResponse,
                course: user.coursesProvidedByCollege,
                // loginHistoryId: loginHistoryEntry._id,
            });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.validateSession = async (req, res) => {
    return res.status(200).json({
        success: true,
        message: "Session is valid",
    });
};

exports.juniorCollegeAdminLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password)
            return res
                .status(400)
                .json({ message: "Email and password are required" });

        // Check if admin exists
        const juniorCollegeAdmin = await JuniorCollegeAdmin.findOne({
            email,
        }).lean();
        if (!juniorCollegeAdmin)
            return res.status(404).json({ message: "Invalid email or password" });

        // Check if active
        if (!juniorCollegeAdmin.active)
            return res
                .status(403)
                .json({ message: "Account deactivated. Contact admin." });

        // Compare passwords
        const isMatch = await bcrypt.compare(password, juniorCollegeAdmin.password);
        if (!isMatch)
            return res.status(401).json({ message: "Invalid email or password" });

        let admin = await Admin.findById(juniorCollegeAdmin.parentAdmin);

        if (!admin)
            return res.status(404).json({ message: "Admin not exists for your a/c" });

        // Generate JWT token
        const token = jwt.sign(
            {
                id: juniorCollegeAdmin._id,
                accountType: juniorCollegeAdmin.accountType,
                email: juniorCollegeAdmin.email,
                authorizedDepartments: juniorCollegeAdmin.authorizedDepartments,
                collegeName: juniorCollegeAdmin.collegeName,
                adminId: admin._id,
            },
            process.env.JWT_SECRET,
            { expiresIn: "24h" },
        );

        const refreshToken = jwt.sign(
            {
                id: juniorCollegeAdmin._id,
            },
            process.env.REFRESH_TOKEN_SECRET,
            {
                expiresIn: "7d",
            },
        );

        res.status(200).json({
            message: "Login successful",
            token,
            refreshToken,
            user: {
                ...juniorCollegeAdmin,
                password: undefined,
                totalTabSwitches: admin.totalTabSwitches,
            },
        });
    } catch (error) {
        console.error("Error logging in college Junior College Admin:", error);
        res.status(500).json({ message: "Server error", error });
    }
};

exports.SendOtp = async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields",
            });
        }

        let result, otp;
        do {
            otp = otpGenerator.generate(6, {
                upperCaseAlphabets: false,
                lowerCaseAlphabets: false,
                specialChars: false,
            });

            result = await OTP.findOne({ otp: otp });
        } while (result);
        const otpPayload = { email, otp };

        await OTP.create(otpPayload);

        await mailSender(
            email,
            "Aptitude guru Hem",
            emailVerificationTemplate(otp),
        );
        return res.status(200).json({
            success: true,
            otp: otp,
            message: "OTP Sent Successfully",
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.otpValidation = async (req, res) => {
    console.log("comming")
    try {
        const { email, otp, userType } = req.body;
        if (!otp) {
            return res.status(400).json({
                success: false,
                message: "Missing required fields",
            });
        }
        const response = await OTP.find({ email }).sort({ createdAt: -1 }).limit(1);

        if (response.length === 0 || otp !== response[0].otp) {
            return res.status(400).json({
                success: false,
                message: "Invalid OTP",
            });
        }

        let user;

        switch (userType) {
            case "SuperAdmin":
                user = await SuperAdmin.findOne({ email });
                break;
            case "Admin":
                user = await Admin.findOne({ email }).populate("courseAccess");
                break;
        }

        const tokenPayload = {
            email: user.email,
            id: user._id,
            accountType: user.accountType,
        };

        if (user.accountType !== "SuperAdmin") {
            tokenPayload.collegeName = user?.collegeName;
        }

        const token = jwt.sign(tokenPayload, process.env.JWT_SECRET, {
            expiresIn: "24h",
        });

        const refreshToken = jwt.sign(
            {
                id: user._id,
            },
            process.env.REFRESH_TOKEN_SECRET,
            {
                expiresIn: "7d",
            },
        );
        user.token = token;
        user.password = undefined;

        const options = {
            expires: new Date(Date.now() + 1 * 24 * 60 * 60 * 1000),
            httpOnly: true,
        };

        return res.cookie("token", token, options).status(200).json({
            success: true,
            token,
            refreshToken,
            user,
            message: "Login successfully.",
        });
    } catch (err) {
        return res.status(500).json({
            success: false,
            message: "Internal server error",
            error: err?.message,
        });
    }
};

exports.getAllAdminRequests = async (req, res) => {
  try {
    const userId = req.user.id;
    const { page = 1, limit = LIMIT } = req.query;
    const skip = (page - 1) * limit;

    if (!userId) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    const getAll = await SuperAdmin.findById(userId)
      .select("listOfCollegeRequests")
      .populate("listOfCollegeRequests");

    const totalRequests = getAll.listOfCollegeRequests.length;
    const paginatedRequests = getAll.listOfCollegeRequests.slice(
      skip,
      skip + parseInt(limit),
    );
    return res.status(200).json({
      message: "Data found success",
      success: true,
      getAll: paginatedRequests,
      totalPages: Math.ceil(totalRequests / parseInt(limit)),
      totalRequests,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err?.message,
    });
  }
};

exports.getAllCourseAccessForSpecificAdmin = async (req, res) => {
  try {
    const { id } = req.query;
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }
    const courseProviders = await CourseProvider.find({ admin: id }).sort({
      year: "asc",
    });

    return res.status(200).json({
      message: "Course Access",
      success: true,
      courseProviders,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: err?.message,
    });
  }
};