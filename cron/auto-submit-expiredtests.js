const AGHOnProgressAssessment = require("../models/agh-assessments/onProgressAssessments");
const { submitSection } = require("../controllers/agh-assessments");
const { submitAGHAssessment } = require("../controllers/agh-assessments");


// ─── Schedule: runs every minute ─────────────────────────────────────
cron.schedule("0 * * * * *", async () => {
    console.log("🔥 CRON TRIGGERED", new Date().toISOString());
    try {
        //await processExpiredTests();
        await processExpiredAGHAssessments();
    } catch (err) {
        console.error("[CRON] Top-level error:", err.message);
    }
});

async function processExpiredAGHAssessments() {
    const now = Date.now();

    // ── Release stale locks ───────────────────────────────────────────
    await AGHOnProgressAssessment.updateMany(
        {
            isAutoSubmitted: false,
            processingLockedAt: { $ne: null, $lte: new Date(now - STALE_LOCK_MS) },
        },
        { $set: { processingLockedAt: null } },
    );

    // ── 1. Assessment type: whole timer expired ───────────────────────
    const expiredAssessmentType = await AGHOnProgressAssessment.find({
        isAutoSubmitted: false,
        processingLockedAt: null,
        timerRunType: "Assessment",
        $expr: {
            $lte: [
                {
                    $add: [
                        { $toLong: "$testStartedAt" },
                        { $multiply: ["$duration", 60000] },
                    ],
                },
                now,
            ],
        },
    })
        .select("_id")
        .lean();

    if (expiredAssessmentType.length > 0) {
        console.log(
            `[CRON-AGH] ${expiredAssessmentType.length} expired Assessment-type found`,
        );
    }

    for (const { _id } of expiredAssessmentType) {
        await processSingleAGHAssessment(_id, "Assessment");
    }

    // ── 2. Section type: all sections done but submitAGHAssessment ────
    //       failed previously → finalize directly
    const completedButNotFinalized = await AGHOnProgressAssessment.find({
        isAutoSubmitted: false,
        processingLockedAt: null,
        timerRunType: "Section",
        $expr: { $gte: ["$completedSections", "$totalSections"] }, // ← all sections done
    })
        .select("_id")
        .lean();

    if (completedButNotFinalized.length > 0) {
        console.log(
            `[CRON-AGH] ${completedButNotFinalized.length} completed but not finalized found`,
        );
    }

    for (const { _id } of completedButNotFinalized) {
        await processSingleAGHAssessment(_id, "FinalizeOnly"); // skip submitSection, go straight to submitAGHAssessment
    }

    // ── 3. Section type: current section timer expired ────────────────
    const allActiveSectionType = await AGHOnProgressAssessment.find({
        isAutoSubmitted: false,
        processingLockedAt: null,
        timerRunType: "Section",
        $expr: { $lt: ["$completedSections", "$totalSections"] }, // sections still remaining
    }).lean();

    const expiredSectionType = allActiveSectionType.filter((a) => {
        const currentSection = a.sections[a.currentSectionIndex];
        if (!currentSection?.sectionDuration) return false;

        const sectionEndTime =
            new Date(a.sectionStartedAt).getTime() +
            currentSection.sectionDuration * 60 * 1000;

        return sectionEndTime <= now;
    });

    if (expiredSectionType.length > 0) {
        console.log(
            `[CRON-AGH] ${expiredSectionType.length} expired Section-type found`,
        );
    }

    for (const assessment of expiredSectionType) {
        await processSingleAGHAssessment(assessment._id, "Section");
    }
}
async function callSubmitAGHAssessment(assessment) {
    const fakeReq = {
        user: { id: assessment.user.toString() },
        body: { assessmentId: assessment._id.toString() },
    };

    const fakeRes = {
        json(data) {
            console.log(
                `[CRON-AGH] submitAGHAssessment response:`,
                JSON.stringify(data),
            );
        },
        status(code) {
            return {
                json(data) {
                    if (code >= 400) {
                        throw new Error(
                            `submitAGHAssessment failed ${code}: ${JSON.stringify(data)}`,
                        );
                    }
                    console.log(
                        `[CRON-AGH] submitAGHAssessment status(${code}):`,
                        JSON.stringify(data),
                    );
                },
            };
        },
    };

    await submitAGHAssessment(fakeReq, fakeRes);
}
async function processSingleAGHAssessment(assessmentId, timerRunType) {
    const assessment = await AGHOnProgressAssessment.findOneAndUpdate(
        {
            _id: assessmentId,
            isAutoSubmitted: false,
            processingLockedAt: null,
        },
        { $set: { processingLockedAt: new Date() } },
        { new: true },
    );

    if (!assessment) return;

    try {
        console.log(
            `[CRON-AGH] 🚀 Processing | timerRunType: ${timerRunType} | id: ${assessmentId}`,
        );

        if (timerRunType === "Assessment" || timerRunType === "FinalizeOnly") {
            // ── Whole timer expired OR all sections done → submit directly ──
            await callSubmitAGHAssessment(assessment);

            // document is deleted inside submitAGHAssessment
            // just update User so they can start new tests
            await User.findByIdAndUpdate(assessment.user, {
                $set: { testRemaining: null },
            });

            console.log(
                `[CRON-AGH] ✅ Assessment finalized: ${assessmentId} | type: ${timerRunType}`,
            );
        } else {
            // ── Section expired → submit current section ──────────────────
            const isLastSection = await callSubmitSection(assessment);

            if (isLastSection) {
                // Last section done → finalize
                await callSubmitAGHAssessment(assessment);

                await User.findByIdAndUpdate(assessment.user, {
                    $set: { testRemaining: null },
                });

                console.log(
                    `[CRON-AGH] ✅ Last section + assessment finalized: ${assessmentId}`,
                );
            } else {
                // More sections remain → release lock, next cron tick handles next section
                await AGHOnProgressAssessment.findByIdAndUpdate(assessmentId, {
                    $set: { processingLockedAt: null },
                });

                console.log(
                    `[CRON-AGH] ✅ Section submitted, next section pending: ${assessmentId}`,
                );
            }
        }
    } catch (err) {
        console.error(`[CRON-AGH] ❌ Failed for AGH ${assessmentId}:`, err.message);

        // If submitAGHAssessment deleted the doc, nothing to unlock
        // If it failed before deletion, release the lock so it retries
        const stillExists = await AGHOnProgressAssessment.exists({
            _id: assessmentId,
        });
        if (stillExists) {
            await AGHOnProgressAssessment.findByIdAndUpdate(assessmentId, {
                $set: { processingLockedAt: null },
            });
        }
    }
}

module.exports = { processExpiredAGHAssessments };