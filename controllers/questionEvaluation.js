const axios = require("axios");
const CodingProblemModal = require("../models/Practice-portal/codingProblems");
const CodingProblemTestcases = require("../models/Practice-portal/codingProblemTestcases");
const Code = require("../models/Practice-portal/code");
const TopicTags = require("../models/Practice-portal/topicTag");
const CompanyTags = require("../models/Practice-portal/companyTag");
const Question = require("../models/Questions");
const CourseProvide = require("../models/CourseProvider.js")
const {
  SQLQuestion: SqlQuestion,
  Testcase: SqlTestcaseSchema,
} = require("../models/sql-question");
// const { LIMIT } = require("../constants/constants");
const LIMIT = 30;
require("dotenv").config();

const getPagination = (query) => {
  const page = Math.max(parseInt(query.page || "1", 10), 1);
  const limit = Math.max(parseInt(query.limit || LIMIT || "20", 10), 1);
  return {
    page,
    limit,
    skip: (page - 1) * limit,
  };
};

const getSelectedLanguage = (languageId) => {
  switch (Number(languageId)) {
    case 50:
      return "c";
    case 54:
      return "cpp";
    case 62:
      return "java";
    case 71:
      return "python";
    default:
      return null;
  }
};

const buildTopicFilter = ({ topic, search, questionType }) => {
  const filterObj = {};

  if (topic) {
    filterObj.topicTags = { $in: [topic] };
  }

  if (search) {
    if (questionType === "MCQ") {
      filterObj.question = { $regex: search, $options: "i" };
    } else {
      filterObj.title = { $regex: search, $options: "i" };
    }
  }

  return filterObj;
};

exports.getCodingProblems = async (req, res) => {
  try {
    const { superAdminJuniorId, topic, search = "", problemSetId = "" } = req.query;
    const { limit, skip } = getPagination(req.query);

    const filterObj = buildTopicFilter({ topic, search, questionType: "CODING" });

    if (superAdminJuniorId) {
      filterObj.createdBy = superAdminJuniorId;
      filterObj.status = "Draft";
    } else {
      filterObj.status = "Publish";
    }

    if (problemSetId) {
      filterObj.problemSets = { $nin: [problemSetId] };
    }

    const codingProblems = await CodingProblemModal.find(filterObj)
      .skip(skip)
      .limit(limit)
      .select("title difficulty")
      .lean();
    const totalCount = await CodingProblemModal.countDocuments(filterObj);

    return res.status(200).json({
      success: true,
      message: "Coding problems",
      data: codingProblems,
      totalCount,
      hasMore: skip + limit < totalCount,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getCodingProblem = async (req, res) => {
  try {
    const { codingProblemId } = req.params;
    const user = req.user;

    if (!codingProblemId) {
      return res.status(400).json({
        success: false,
        message: "missing required fields",
      });
    }

    const filterObj = { _id: codingProblemId };
    if (user?.accountType === "SuperAdminJunior") {
      filterObj.createdBy = user.id;
    }

    const codingProblem = await CodingProblemModal.findOne(filterObj)
      .populate("companyTags", "name")
      .populate("topicTags", "name")
      .lean();

    if (!codingProblem) {
      return res.status(404).json({
        success: false,
        message: "Coding problem not found",
      });
    }

    const testcases = await CodingProblemTestcases.find({
      codingProblem: codingProblemId,
    })
      .select("input output visibleToUser")
      .lean();

    const codes = await Code.find({ codingProblem: codingProblemId })
      .select("-solutionCode")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Coding problem",
      data: {
        ...codingProblem,
        testcases,
        codes,
      },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getSqlProblems = async (req, res) => {
  try {
    const { topic, search = "" } = req.query;
    const { limit, skip } = getPagination(req.query);
    const filterObj = buildTopicFilter({ topic, search, questionType: "SQL" });

    const sqlProblems = await SqlQuestion.find(filterObj)
      .skip(skip)
      .limit(limit)
      .select("title difficulty")
      .lean();
    const totalCount = await SqlQuestion.countDocuments(filterObj);

    return res.status(200).json({
      success: true,
      message: "Sql problems",
      data: sqlProblems,
      totalCount,
      hasMore: skip + limit < totalCount,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getSqlProblem = async (req, res) => {
  try {
    const { codingProblemId } = req.params;

    if (!codingProblemId) {
      return res.status(400).json({
        success: false,
        message: "missing required fields",
      });
    }

    const sqlProblem = await SqlQuestion.findById(codingProblemId)
      .populate("topicTags", "name")
      .lean();

    if (!sqlProblem) {
      return res.status(404).json({
        success: false,
        message: "SQL problem not found",
      });
    }

    const testcases = await SqlTestcaseSchema.find({
      questionId: codingProblemId,
    }).lean();

    return res.status(200).json({
      success: true,
      message: "SQL problem",
      data: {
        ...sqlProblem,
        testcases,
      },
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getMcqProblems = async (req, res) => {
  try {
    const { topic, search = "", problemSetId = "" } = req.query;
    const { limit, skip } = getPagination(req.query);
    const filterObj = buildTopicFilter({ topic, search, questionType: "MCQ" });

    filterObj.questionType = { $exists: false };

    if (problemSetId) {
      filterObj.problemSets = { $nin: [problemSetId] };
    }

    const mcqProblems = await Question.find(filterObj)
      .skip(skip)
      .limit(limit)
      .select("question questionLevel")
      .lean();
    const totalCount = await Question.countDocuments(filterObj);

    const data = mcqProblems.map((problem) =>
      problem?.questionLevel ? problem : { ...problem, questionLevel: "Easy" },
    );

    return res.status(200).json({
      success: true,
      message: "MCQ problems",
      data,
      totalCount,
      hasMore: skip + limit < totalCount,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getAllProblemsByQuestionType = async (req, res) => {
  try {
    const { questions_type, topic, search = "" } = req.query;
    const filterObj = buildTopicFilter({ topic, search, questionType: questions_type });
    let data = [];

    if (questions_type === "CODING") {
      data = await CodingProblemModal.find(filterObj)
        .select("title difficulty")
        .lean();
    } else if (questions_type === "SQL") {
      data = await SqlQuestion.find(filterObj)
        .select("title difficulty")
        .lean();
    } else {
      filterObj.questionType = { $exists: false };
      data = await Question.find(filterObj)
        .select("question questionLevel")
        .lean();
    }

    return res.status(200).json({
      success: true,
      message: "Problems",
      data,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getTopicTags = async (req, res) => {
  try {
    const tags = await TopicTags.find({}).select("name").lean();
    return res.status(200).json({
      success: true,
      message: "Topic tags",
      data: tags,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getCompanyTags = async (req, res) => {
  try {
    const tags = await CompanyTags.find({}).select("name").lean();
    return res.status(200).json({
      success: true,
      message: "Company tags",
      data: tags,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.getCodingProblemPartialCode = async (req, res) => {
  try {
    const { codingProblemId } = req.params;
    const { languageId } = req.query;

    if (!codingProblemId || !languageId) {
      return res.status(400).json({
        success: false,
        message: "missing required fields",
      });
    }

    const code = await Code.findOne({
      codingProblem: codingProblemId,
      languageId,
    })
      .select("-solutionCode")
      .lean();

    return res.status(200).json({
      success: true,
      message: "Partial code",
      data: code,
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      message: "internal server error",
      error: err?.message,
    });
  }
};

exports.codingProblemTestCreateSubmissionForRunAndTest = async (req, res) => {
  try {
    const judgeURL = process.env.NEW_COMPILER_URL;
    if (!judgeURL) {
      console.error("NEW_COMPILER_URL is not defined in environment variables");
      return res.status(500).json({
        message: "Judge service not configured",
      });
    }

    const { code, codingProblemId, languageId, input } = req.body;
    if (!code || !codingProblemId || !languageId || !input) {
      return res.status(400).json({
        success: false,
        message: "missing required fields",
      });
    }

    const solutionCode = await Code.findOne({
      codingProblem: codingProblemId,
      languageId,
    }).lean();

    if (!solutionCode?.solutionCode) {
      return res.status(404).json({
        success: false,
        message: "Solution code not found for selected language",
      });
    }

    const selectedLanguage = getSelectedLanguage(languageId);
    if (!selectedLanguage) {
      return res.status(400).json({ message: "Unsupported language" });
    }

    const testCase = { input: String(input).trim(), output: "" };
    const [partialRes, workingRes] = await Promise.all([
      axios.post(
        `${judgeURL}/compileSubmission`,
        { code, selectedLanguage, testCases: [testCase] },
        { timeout: 30000 },
      ),
      axios.post(
        `${judgeURL}/compileSubmission`,
        { code: solutionCode.solutionCode, selectedLanguage, testCases: [testCase] },
        { timeout: 30000 },
      ),
    ]);

    const partialResult = partialRes.data;
    const workingResult = workingRes.data;

    if (partialResult?.status?.id === 6) {
      return res.status(200).json({
        ...partialResult,
        results: undefined,
        compile_output: partialResult.compile_output || "",
      });
    }

    if (partialResult?.status?.id > 4) {
      return res.status(200).json({
        ...partialResult,
        results: undefined,
        compile_output: partialResult.compile_output || "",
        stderr: partialResult.stderr || "",
      });
    }

    const userOutput = (partialResult?.results?.[0]?.actualOutput || "").trim();
    const correctOutput = (workingResult?.results?.[0]?.actualOutput || "").trim();
    const accepted = userOutput === correctOutput;

    return res.status(200).json({
      ...partialResult,
      results: undefined,
      status: {
        id: accepted ? 3 : 4,
        description: accepted ? "Accepted" : "Wrong Answer",
      },
      stdout: userOutput,
      expected_output: correctOutput,
      totalTestCases: 1,
      totalPassedTestCases: accepted ? 1 : 0,
    });
  } catch (err) {
    const status = err?.response?.status || 500;
    return res.status(status).json({
      message: status === 502 ? "Compiler service unavailable" : "Something went wrong. Try again.",
      err: err?.message || "Internal Server Error",
    });
  }
};

exports.codingProblemTestCreateSubmissionForSubmit = async (req, res) => {
  try {
    const judgeURL = process.env.NEW_COMPILER_URL;
    if (!judgeURL) {
      console.error("NEW_COMPILER_URL is not defined in environment variables");
      return res.status(500).json({
        message: "Compiler service not configured",
      });
    }

    const { code, codingProblemId, languageId, testCases } = req.body;
    if (!code || !codingProblemId || !languageId) {
      return res.status(400).json({
        success: false,
        message: "missing required fields",
      });
    }

    const selectedLanguage = getSelectedLanguage(languageId);
    if (!selectedLanguage) {
      return res.status(400).json({ message: "Unsupported language" });
    }

    const codingProblemTestCases = await CodingProblemTestcases.find({
      codingProblem: codingProblemId,
    })
      .sort({ _id: 1 })
      .lean();

    let resolvedTestCases = codingProblemTestCases.map((tc) => ({
      input: String(tc.input || ""),
      output: String(tc.output || ""),
    }));

    if (resolvedTestCases.length === 0 && Array.isArray(testCases)) {
      resolvedTestCases = testCases.map((tc) => ({
        input: String(tc.input || ""),
        output: String(tc.output || ""),
      }));
    }

    const submissionResult = await axios.post(
      `${judgeURL}/compileSubmission`,
      {
        code,
        selectedLanguage,
        testCases: resolvedTestCases,
      },
      { timeout: 60000 },
    );

    const result = submissionResult.data;

    if (result?.status?.id === 6) {
      return res.status(200).json({
        ...result,
        results: undefined,
        compile_output: result.compile_output || "",
      });
    }

    if (result?.status?.id > 4) {
      return res.status(200).json({ ...result, results: undefined });
    }

    return res.status(200).json({
      ...result,
      results: undefined,
      showPercentage: "showPercentage",
    });
  } catch (err) {
    const status = err?.response?.status || 500;
    return res.status(status).json({
      message: status === 502 ? "Compiler service unavailable" : "Something went wrong. Try again.",
      err: err?.message || "Internal Server Error",
    });
  }
};
