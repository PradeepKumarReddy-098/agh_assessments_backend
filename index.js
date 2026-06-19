const { cloudinaryConnect } = require("./config/cloudinary");
// require("./cron/auto-submit-expiredtests");
// require("./cron/delete-images.js");
const express = require("express");
const database = require("./config/database");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const dotenv = require("dotenv");
const fileUpload = require("express-fileupload");
const app = express();
const aghAssessmentRoutes = require("./routes/agh-assessments.routes.js");
const superAdminAssessmentRoutes = require("./routes/superadmin-assessments.routes.js");
const adminRoutes = require('./routes/admin_routes.js')
const authRoutes = require("./routes/auth.routes.js");
const codingRoutes = require("./routes/coding_routes");
const adminbatchRoutes = require("./routes/admin_batch_routes");
const getUsersRoutes =  require("./routes/getUsers.js")
const { normalizeEmail } = require("./middlewares/auth.js");

dotenv.config();
const PORT = process.env.PORT || 21000;

database.connect();
cloudinaryConnect();

app.use(
    cors({
        origin: true,
        credentials: true,
        methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"],
    }),
);

// ─── Core Middleware ──────────────────────────────────────────────────────────
app.use(cookieParser());
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ extended: true, limit: "100mb" }));
app.use(normalizeEmail);
//app.use("/api/v1/mock-interviewroute", mockInterviewRoute);
const sharedFileUploadMiddleware = fileUpload({
    useTempFiles: true,
    tempFileDir: "/tmp",
});

app.use(sharedFileUploadMiddleware);

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/superadmin-assessments", superAdminAssessmentRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/agh-assessments", aghAssessmentRoutes);
app.use("/api/v1/code", codingRoutes);
app.use("/api/v1/admin-batch", adminbatchRoutes);
app.use("/api/v1/getUsers", getUsersRoutes);

app.get("/", (req, res) => {
    return res.json({
        success: true,
        message: "Your Server is up and running",
    });
});

app.get("/api/health", (req, res) => {
    res.status(200).send("OK");
});

app.use((err, req, res, next) => {
    console.error("🔴 ERROR:", err.message);
    console.error("🔴 URL:", req.method, req.originalUrl);
    console.error("🔴 STACK:", err.stack);
    res.status(500).send(err.message);
});

const server = app.listen(PORT, "0.0.0.0", async () => {
    console.log(`🚀 Server running at http://0.0.0.0:${PORT}`);
});

server.keepAliveTimeout = 120000; // ← ADD THIS
server.headersTimeout = 121000; // ← ADD THIS
