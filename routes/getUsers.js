const express = require("express");
const router = express.Router();
const {getAllColleges,getAllDeactivatedColleges} = require("../controllers/getUserData.js")
const { auth, isSuperAdmin } = require("../middlewares/auth");

router.get("/getAllcolleges", auth, isSuperAdmin, getAllColleges);
router.get(
  "/getAlldeactivatedcolleges",
  auth,
  isSuperAdmin,
  getAllDeactivatedColleges,
);

module.exports = router;