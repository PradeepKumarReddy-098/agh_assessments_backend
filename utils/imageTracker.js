const MediaRegistry = require("../models/Practice-portal/mediaRegistry");

/**
 * Extracts Cloudinary URLs and syncs the MediaRegistry array.
 * @param {String} textContent - The Markdown text to scan (e.g., solutionApproach)
 * @param {ObjectId} userId - The ID of the user saving the content
 * @param {ObjectId} documentId - The ID of the Note or Coding Problem
 * @param {String} modelType - "CodingProblemNote" or "CodingProblemModal"
 */
exports.syncMediaReferences = async (textContent, userId, documentId, modelType) => {
  
  const extractUrls = (text) => {
    if (!text) return [];
    const regex = /!\[.*?\]\((https:\/\/res\.cloudinary\.com\/.*?)\)/g;
    let match;
    const urls = [];
    while ((match = regex.exec(text)) !== null) {
      urls.push(match[1]);
    }
    return [...new Set(urls)];
  };

  const activeUrls = extractUrls(textContent);

  try {
    if (activeUrls.length > 0) {
      await MediaRegistry.updateMany(
        {
          userId: userId,
          imageUrl: { $in: activeUrls },
        },
        {
          $set: { status: "ACTIVE" },
          $addToSet: { 
            referencedIn: { docId: documentId, modelType: modelType } 
          },
        }
      );
    }

    await MediaRegistry.updateMany(
      {
        userId: userId,
        "referencedIn.docId": documentId, 
        imageUrl: { $nin: activeUrls },
      },
      {
        $pull: { 
          referencedIn: { docId: documentId } 
        },
      }
    );
  } catch (error) {
    console.error("Failed to sync media references:", error);
  }
};