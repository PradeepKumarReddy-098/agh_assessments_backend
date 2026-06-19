const express = require("express");
const {
  getCodingProblems,
  getCodingProblem,
  getAllProblemsByQuestionType,
  getTopicTags,
  getCompanyTags,
  getCodingProblemPartialCode,
  codingProblemTestCreateSubmissionForRunAndTest,
  codingProblemTestCreateSubmissionForSubmit,
  getSqlProblems,
  getSqlProblem,
  getMcqProblems,
} = require("../controllers/questionEvaluation");
const {
  auth,
  haveAllowedRole,
  isAdminorisSuperadmin,
  isSuperAdminOrIsSuperAdminJunior,
} = require("../middlewares/auth");

const router = express.Router();

// AGH assessment creation: select existing questions.
router.get("/sa/coding-problems", auth, haveAllowedRole, getCodingProblems);
router.get(
  "/sa/coding-problems/:codingProblemId",
  auth,
  isSuperAdminOrIsSuperAdminJunior,
  getCodingProblem,
);
router.get("/sa/sql-problems", auth, isAdminorisSuperadmin, getSqlProblems);
router.get(
  "/sa/sql-problems/:codingProblemId",
  auth,
  isAdminorisSuperadmin,
  getSqlProblem,
);
router.get("/sa/mcq-problems", auth, isAdminorisSuperadmin, getMcqProblems);
router.get("/sa/topic-tags", auth, getTopicTags);
router.get("/sa/company-tags", auth, getCompanyTags);
router.get(
  "/sa/all-problems-by-question-type",
  auth,
  isAdminorisSuperadmin,
  getAllProblemsByQuestionType,
);

// AGH assessment attempt: user runs/submits selected coding questions.
router.get(
  "/coding-problems/:codingProblemId/partial-code",
  auth,
  getCodingProblemPartialCode,
);
router.post(
  "/coding-problems-test-page/:codingProblemId/code/run/submission",
  auth,
  codingProblemTestCreateSubmissionForRunAndTest,
);
router.post(
  "/coding-problems-test-page/:codingProblemId/code/submit/submission",
  auth,
  codingProblemTestCreateSubmissionForSubmit,
);

module.exports = router;
