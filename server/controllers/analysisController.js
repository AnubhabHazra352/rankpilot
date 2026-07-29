import mongoose from "mongoose";
import Analysis from "../models/Analysis.js";
import { analyzeSeoData } from "../services/geminiServices.js";
import { scrapeUrl } from "../services/scraperService.js";

// Analyze a URL
export const analyzeUrl = async (req, res) => {
    try {
        const { url } = req.body;
        if (!url) return res.status(400).json({ success: false, message: "URL is required" });

        // Validate URL format
        let validUrl;
        try {
            validUrl = new URL(url.startsWith("http") ? url : `https://${url}`);
        } catch (error) {
            return res.status(400).json({ success: false, message: "Invalid URL format" });
        }
        // Create analysis record with processing status
        const analysis = await Analysis.create({ userId: req.userId, url: validUrl.href, status: "processing" });

        // Send immediate response with analysis ID
        res.json({ success: true, message: "Analysis started", analysisId: analysis._id });

        // Run scraping and analysis in background
        try {
            // Step 1: Scrape the URL with BrowserBase
            const scrapeResult = await scrapeUrl(validUrl.href);

            if (!scrapeResult.success) {
                analysis.status = "failed";
                await analysis.save();
                return;
            }

            // Step 2: Analyze with Gemini AI
            const aiResult = await analyzeSeoData(scrapeResult.data);

            if (!aiResult.success) {
                analysis.status = "failed";
                await analysis.save();
                return;
            }

            // Step 3: Save results
            analysis.overallScore = aiResult.data.overallScore || 0;
            analysis.categories = aiResult.data.categories || {};
            analysis.metaData = scrapeResult.data.metaData || {};
            analysis.heading = scrapeResult.data.headings || scrapeResult.data.heading || {};
            analysis.links = scrapeResult.data.links || {};
            analysis.images = scrapeResult.data.images || {};
            analysis.keywords = aiResult.data.keywords || [];
            analysis.issues = aiResult.data.issues || [];
            analysis.pageSize = scrapeResult.data.pageSize || 0;
            analysis.wordCount = scrapeResult.data.wordCount || 0;
            analysis.status = "completed";

            await analysis.save();

        } catch (bgError) {
            console.error("Background analysis error:", bgError.message);
            try {
                analysis.status = "failed";
                await analysis.save();
            } catch (saveError) {
                console.error("Failed to save failed status: ", saveError.message);
            }
        }

    } catch (error) {
        console.error("Analyze URL error:", error.message);
        if (!res.headersSent) {
            res.status(500).json({ success: false, message: "Server error" });
        }
    }
};

// Get analysis by ID
export const getAnalysis = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ success: false, message: "Analysis not found" });
        }
        const doc = await Analysis.findOne({ _id: req.params.id, userId: req.userId });

        if (!doc) return res.status(404).json({ success: false, message: "Analysis not found" });

        const analysis = doc.toObject();
        if (!analysis.headings && analysis.heading) {
            analysis.headings = analysis.heading;
        }
        if (!analysis.categories || typeof analysis.categories.seo !== "number") {
            analysis.categories = {
                seo: analysis.overallScore || 0,
                performance: 80,
                accessibility: analysis.accessibility || 80,
                bestPractices: analysis.bestPractices || 80
            };
        }

        res.json({ success: true, analysis });
    } catch (error) {
        console.error("Get analysis error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Get all analyses for User
export const getAnalyses = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const docs = await Analysis.find({ userId: req.userId }).sort({ createdAt: -1 }).skip(skip).limit(limit).select("-issues -keywords");
        const total = await Analysis.countDocuments({ userId: req.userId });

        const analyses = docs.map((doc) => {
            const analysis = doc.toObject();
            if (!analysis.headings && analysis.heading) {
                analysis.headings = analysis.heading;
            }
            if (!analysis.categories || typeof analysis.categories.seo !== "number") {
                analysis.categories = {
                    seo: analysis.overallScore || 0,
                    performance: 80,
                    accessibility: analysis.accessibility || 80,
                    bestPractices: analysis.bestPractices || 80
                };
            }
            return analysis;
        });

        res.json({ success: true, analyses, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
    } catch (error) {
        console.error("Get analyses error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};

// Delete analysis
export const deleteAnalyses = async (req, res) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) {
            return res.status(404).json({ success: false, message: "Analysis not found" });
        }
        const result = await Analysis.findOneAndDelete({ _id: req.params.id, userId: req.userId });
        if (!result) return res.status(404).json({ success: false, message: "Analysis not found" });

        res.json({ success: true, message: "Analysis deleted" });

    } catch (error) {
        console.error("Delete analysis error:", error.message);
        res.status(500).json({ success: false, message: "Server error" });
    }
};
