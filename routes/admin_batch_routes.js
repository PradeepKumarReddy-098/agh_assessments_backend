const express = require("express");
const { auth } = require("../middlewares/auth");
const { getBatchesDropdownCollegeadmin } = require("../controllers/admin_batch");

const router = express.Router();

router.get("/getbatches-of-dropdown", auth, getBatchesDropdownCollegeadmin);

module.exports = router;
