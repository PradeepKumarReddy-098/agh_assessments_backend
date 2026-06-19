const { parse, isValid } = require("date-fns");
const { fromZonedTime } = require("date-fns-tz");
//Fisher–Yates shuffle Algorithm
function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        let j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function selectQuestions(questions, total) {
    const shuffled = shuffleArray(questions);
    return shuffled.slice(0, total);
}

function formatQuestion(question, mark) {
    return {
        _id: question._id,
        question: question.question,
        questionImage: question.questionImage,
        optionA: question.optionA,
        optionAImage: question.optionAImage,
        optionB: question.optionB,
        optionBImage: question.optionBImage,
        optionC: question.optionC,
        optionCImage: question.optionCImage,
        optionD: question.optionD,
        optionDImage: question.optionDImage,
        answerKey: "",
        preview: false,
        mark: mark,
    };
}

function formatLsrwQuestion(lsrwSet, mark) {
    // console.log("The lsrw set:", lsrwSet);

    return {
        _id: lsrwSet._id,
        paragraph: lsrwSet.paragraph,
        autoLink: lsrwSet.autoLink,
        questionLevel: lsrwSet.questionLevel || "",
        questionImage: lsrwSet.questionImage || "",
        audioUrl: lsrwSet.audioUrl || "",
        questions: (lsrwSet.Questions || lsrwSet.questions || []).map((q) => ({
            _id: q._id,
            question: q.question,
            // ❌ REMOVE THIS LINE: correctAnswer: q.correctAnswer || "",
            questionImage: q.questionImage || "",
            optionA: q.optionA || "",
            optionAImage: q.optionAImage || "",
            optionB: q.optionB || "",
            optionBImage: q.optionBImage || "",
            optionC: q.optionC || "",
            optionCImage: q.optionCImage || "",
            optionD: q.optionD || "",
            optionDImage: q.optionDImage || "",
            questionType: q.questionType,
            answerKey: "", // ✅ Empty, so students can't see
            preview: false,
            mark: mark,
        })),
    };
}
function formatCodingQuestion(question, mark, defaultCodingLanguage) {
    if (question.title) {
        return {
            ...question,
            selectedLanguage: defaultCodingLanguage,
            submitted: false,
            preview: false,
            mark: mark,
        };
    }

    return {
        _id: question._id,
        question: question.question || "No question provided",
        questiontopic: question.questiontopic || "No topic provided", // Include questiontopic
        questionLevel: question.questionLevel || "No level provided", // Include questionLevel
        output1: question.output1 || "No output1 provided",
        output2: question.output2 || "No output2 provided",
        partialcode: question.partialcode || "",
        partialcodeC: question.partialcodeC || "",
        partialcodeJava: question.partialcodeJava || "",
        partialcodePython: question.partialcodePython || "",
        basicCodeCpp: question.partialcode || "",
        basicCodeC: question.partialcodeC || "",
        basicCodeJava: question.partialcodeJava || "",
        basicCodePython: question.partialcodePython || "",
        explanation1: question.explanation1 || "",
        explanation2: question.explanation2 || "",
        task: question.task || "No task provided",
        testcase1: question.testcase1 || "No testcase1 provided", // Handle the string test cases
        testcase2: question.testcase2 || "No testcase2 provided", // Handle the string test cases
        testcaseCompilerinput1: question.testcaseCompilerinput1,
        testcaseCompileroutput1: question.testcaseCompileroutput1,
        constrains: question.constrains,
        rulefortestcase: question.rulefortestcase,
        topicTags: question.topicTags,
        selectedLanguage: defaultCodingLanguage,
        submitted: false,
        preview: false,
        mark: mark,
    };
}

function getRandomQuestions(
    easyQuestions,
    mediumQuestions,
    hardQuestions,
    testDetails,
) {
    const selectedEasyQuestions = selectQuestions(
        easyQuestions,
        testDetails.totalEasyQuestions,
    );
    const selectedMediumQuestions = selectQuestions(
        mediumQuestions,
        testDetails.totalMediumQuestions,
    );
    const selectedHardQuestions = selectQuestions(
        hardQuestions,
        testDetails.totalHardQuestions,
    );

    const selectedQuestions = [
        ...selectedEasyQuestions,
        ...selectedMediumQuestions,
        ...selectedHardQuestions,
    ];
    return selectedQuestions;
}

function getRandomCodingQuestions(
    easyQuestions,
    mediumQuestions,
    hardQuestions,
    testDetails,
) {
    const selectedEasyQuestions = selectQuestions(
        easyQuestions,
        testDetails.totalEasyCodingQuestions,
    );
    const selectedMediumQuestions = selectQuestions(
        mediumQuestions,
        testDetails.totalMediumCodingQuestions,
    );
    const selectedHardQuestions = selectQuestions(
        hardQuestions,
        testDetails.totalHardCodingQuestions,
    );

    const selectedQuestions = [
        ...selectedEasyQuestions,
        ...selectedMediumQuestions,
        ...selectedHardQuestions,
    ];

    return selectedQuestions;
}

function seperateQuestionsBasedOnLevel(questions, testType) {
    const result = {
        easyQuestions: [],
        mediumQuestions: [],
        hardQuestions: [],
    };

    for (const question of questions) {
        if (question.questionLevel === "Easy" || question.difficulty === "Easy") {
            result.easyQuestions.push(question);
        } else if (
            question.questionLevel === "Medium" ||
            question.difficulty === "Medium"
        ) {
            result.mediumQuestions.push(question);
        } else if (
            question.questionLevel === "Hard" ||
            question.difficulty === "Hard"
        ) {
            result.hardQuestions.push(question);
        }
    }
    return result;
}

function isEligibleForTest(courseAccess, data) {
    return courseAccess.some((course) => {
        if (course.yearUg !== data.year || course.ugorpg !== data.ugorpg) {
            return false;
        }

        return course.departments.some((department) => {
            if (department.department !== data.department) {
                return false;
            }

            const currentDate = new Date(department.currentDate);
            const expiryDate = new Date(currentDate);
            expiryDate.setDate(currentDate.getDate() + department.duration);

            const today = new Date();
            today.setHours(0, 0, 0, 0);

            return today <= expiryDate;
        });
    });
}

function getFormattedDateTimeForScheduledTest() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");

    return {
        formattedDate: `${year}-${month}-${day}`,
        formattedTime: `${hours}:${minutes}`,
    };
}

// function convertTimeToMs({ minutes = 0, seconds = 0, milliseconds = 0 }) {
//   return minutes * 60 * 1000 + seconds * 1000 + milliseconds;
// }
function convertTimeToMs({ hours = 0, minutes = 0, seconds = 0 }) {
    return hours * 60 * 60 * 1000 + minutes * 60 * 1000 + seconds * 1000;
}

const convertMillisecondsTOMSM = (timeInMs) => {
    const totalSeconds = Math.floor(timeInMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    const milliseconds = Math.floor(timeInMs % 1000);

    return {
        minutes,
        seconds,
        milliseconds,
    };
};

function convertCodingQuestionToCodingProblemMarkdown(data) {
    let md = [];

    md.push((data.question || "").trim(), "");

    // Input format
    if (data.rulefortestcase) {
        md.push("### Input Format");
        md.push(data.rulefortestcase.trim(), "");
    }

    // Examples
    md.push("### Examples");

    let exampleCount = 1;
    for (let key in data) {
        if (key.startsWith("testcase")) {
            let num = key.replace("testcase", "");
            let inputStr = data[key]?.replace(/\s+/g, " ").trim();

            let outputKey = "output" + num;
            let explanationKey = "explanation" + num;

            if (data[outputKey]) {
                md.push(`#### Example ${exampleCount}`);
                md.push("**Input:**");
                md.push("```");
                md.push(inputStr?.replace(/(\w+=)/g, "").trim());
                md.push("```");
                md.push("**Output:**");
                md.push("```");
                md.push(data[outputKey]);
                md.push("```");

                if (data[explanationKey]) {
                    md.push("**Explanation:**");
                    md.push(data[explanationKey].trim());
                }
                md.push("");
                exampleCount++;
            }
        }
    }

    // Task
    if (data.task) {
        md.push("### Task");
        md.push(data.task.trim());
    }

    // Constraints (preserve line breaks)
    if (data.constrains) {
        md.push("### Constraints");
        md.push(data.constrains.trim()?.replace(/\r?\n/g, "  \n")); // Markdown line breaks
        md.push("");
    }

    return md.join("\n");
}

function addMainComments(code) {
    // Regex patterns for C, C++, and Java main function
    const mainPattern =
        /(\b(int|void|public\s+static\s+void)\s+main\s*\([^)]*\)\s*\{)/;

    // Add comment above main function
    let updatedCode = code?.replace(mainPattern, (match) => {
        return `// Main function below\n${match}`;
    });

    return updatedCode;
}

function addMarkerToFunctionBody(partialCode, workingCode) {
    // Match function signatures and bodies in both codes
    const funcRegex = /(\w+\s+\w+\([^)]*\)|\w+\([^)]*\))\s*\{([\s\S]*?)\}/g;

    // Extract function names with empty bodies from partial code
    const emptyFuncs = [];
    let match;
    while ((match = funcRegex.exec(partialCode)) !== null) {
        if (match[2].trim() === "") {
            const funcName = match[1].match(/(\w+)\s*\(/)[1];
            emptyFuncs.push(funcName);
        }
    }

    // Add markers to corresponding function bodies in working code
    const markedCode = workingCode?.replace(funcRegex, (full, signature, body) => {
        const funcName = signature.match(/(\w+)\s*\(/)[1];
        if (emptyFuncs.includes(funcName)) {
            return `${signature} {\n// <~~\n${body.trim()}\n// ~~>\n}`;
        }
        return full;
    });

    return markedCode;
}

function assignTestStatusAndKnowIsEveryTestCompleted(finalTests, behaviour) {
    let unlockedAssigned = false;
    let isEveryTestCompleted = true;

    const updatedData = finalTests.map((topic) => ({
        ...topic,
        subTopics: topic.subTopics.map((test) => {
            if (!test.isCompleted) {
                isEveryTestCompleted = false;
            }

            // behaviour === true → multiple unlocks allowed
            if (behaviour) {
                return {
                    ...test,
                    testStatus: test.isCompleted ? "LOCKED" : "UNLOCKED",
                };
            }

            // behaviour === false → only one global unlock
            if (!test.isCompleted && !unlockedAssigned) {
                unlockedAssigned = true;
                return { ...test, testStatus: "UNLOCKED" };
            }

            return { ...test, testStatus: "LOCKED" };
        }),
    }));

    return {
        updatedData,
        isEveryTestCompleted,
    };
}

function getAveragePercentage(tests, totalKey) {
    if (!tests.length) return 0;

    const totalObtained = tests.reduce((sum, t) => sum + (t.markScored || 0), 0);

    const totalMarks = tests.reduce(
        (sum, t) => sum + (t[totalKey]?.totalMark || 0),
        0,
    );

    return totalMarks ? Math.round((totalObtained / totalMarks) * 100) : 0;
}

const buildDateTime = (date, time) => {
    const dateTimeString = `${date} ${time}`;
    const parsed = parse(dateTimeString, "yyyy-MM-dd HH:mm", new Date());
    if (!isValid(parsed)) {
        return null;
    }
    return fromZonedTime(parsed, "Asia/Kolkata");
};

const isValidYear = (year) => {
    const parsed = parse(year, "yyyy", new Date());
    return isValid(parsed);
};

const remainingLSRWQuestionsConverter = (flatQuestions) => {
    const passagesMap = new Map();

    flatQuestions.forEach((question) => {
        const passageId = question?.passageId;

        if (!passagesMap.has(passageId)) {
            passagesMap.set(passageId, {
                _id: passageId,
                paragraph: question?.paragraph,
                audioUrl: question?.audioUrl,
                questionLevel: question?.questionLevel,
                autoLink: question?.autoLink || "",
                questionImage: question?.questionImage || "",
                questions: [],
            });
        }

        // ✅ Explicitly define what goes into questions
        const questionData = {
            _id: question?._id,
            question: question?.question,
            questionImage: question?.questionImage || "",
            questionAudio: question?.questionAudio,
            questionType: question?.questionType,
            optionA: question?.optionA,
            optionAImage: question?.optionAImage,
            optionB: question?.optionB,
            optionBImage: question?.optionBImage,
            optionC: question?.optionC,
            optionCImage: question?.optionCImage,
            optionD: question?.optionD,
            optionDImage: question?.optionDImage,
            answerKey: question?.answerKey || "",
            writingThing: question?.writingThing || "",
            spokenAnswer: question?.spokenAnswer || "",
            spokenTime: question?.spokenTime || 0,
            preview: question?.preview || false,
            mark: question.mark,
            correctAnswer: question?.correctAnswer, // Only if needed
        };

        passagesMap.get(passageId).questions.push(questionData);
    });

    return Array.from(passagesMap.values());
};

module.exports = {
    getRandomQuestions,
    seperateQuestionsBasedOnLevel,
    formatQuestion,
    formatCodingQuestion,
    getRandomCodingQuestions,
    isEligibleForTest,
    getFormattedDateTimeForScheduledTest,
    convertTimeToMs,
    convertMillisecondsTOMSM,
    convertCodingQuestionToCodingProblemMarkdown,
    addMainComments,
    addMarkerToFunctionBody,
    assignTestStatusAndKnowIsEveryTestCompleted,
    formatLsrwQuestion,
    getAveragePercentage,
    buildDateTime,
    isValidYear,
    remainingLSRWQuestionsConverter,
};
