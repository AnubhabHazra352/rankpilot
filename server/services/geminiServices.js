import { GoogleGenAI, Type } from '@google/genai';

let ai = null;
try {
    if (process.env.GEMINI_API_KEY) {
        ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
} catch (err) {
    console.error("GoogleGenAI initialization error:", err.message);
}

const seoAnalysisSchema = {
    type: Type.OBJECT,
    properties: {
        overallScore: { type: Type.INTEGER },
        categories: {
            type: Type.OBJECT,
            properties: {
                seo: { type: Type.INTEGER },
                performance: { type: Type.INTEGER },
                accessibility: { type: Type.INTEGER },
                bestPractices: { type: Type.INTEGER },
            },
            required: ["seo", "performance", "accessibility", "bestPractices"],
        },
        keywords: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    word: { type: Type.STRING },
                    count: { type: Type.INTEGER },
                    density: { type: Type.NUMBER },
                },
                required: ["word", "count", "density"],
            },
        },
        issues: {
            type: Type.ARRAY,
            items: {
                type: Type.OBJECT,
                properties: {
                    severity: {
                        type: Type.STRING,
                        enum: ["critical", "warning", "info"],
                    },
                    category: { type: Type.STRING },
                    message: { type: Type.STRING },
                    recommendation: { type: Type.STRING },
                },
                required: ["severity", "category", "message", "recommendation"],
            },
        },
    },
    required: ["overallScore", "categories", "keywords", "issues"],
};

function generateFallbackSeoAnalysis(scrapedData) {
    const issues = [];
    const meta = scrapedData.metaData || {};
    const headings = scrapedData.headings || {};
    const images = scrapedData.images || {};
    const loadTime = scrapedData.loadTime || 0;
    const bodyText = scrapedData.bodyText || "";
    const wordCount = scrapedData.wordCount || 0;

    let seoScore = 100;
    let perfScore = 100;
    let accessScore = 100;
    let bestScore = 100;

    // Title checks
    if (!meta.title) {
        seoScore -= 25;
        issues.push({
            severity: "critical",
            category: "SEO",
            message: "Missing Title Tag",
            recommendation: "Add a descriptive <title> tag between 50-60 characters."
        });
    } else if (meta.title.length < 30 || meta.title.length > 60) {
        seoScore -= 10;
        issues.push({
            severity: "warning",
            category: "SEO",
            message: `Title length (${meta.title.length} chars) is not optimal`,
            recommendation: "Keep your page title between 50 to 60 characters for maximum search visibility."
        });
    }

    // Meta description checks
    if (!meta.description) {
        seoScore -= 25;
        issues.push({
            severity: "critical",
            category: "SEO",
            message: "Missing Meta Description",
            recommendation: "Add a compelling meta description tag between 150-160 characters."
        });
    } else if (meta.description.length < 120 || meta.description.length > 160) {
        seoScore -= 10;
        issues.push({
            severity: "warning",
            category: "SEO",
            message: `Meta Description length (${meta.description.length} chars) is suboptimal`,
            recommendation: "Optimize meta description to be between 150 and 160 characters."
        });
    }

    // Heading checks
    if (!headings.h1 || headings.h1 === 0) {
        seoScore -= 20;
        issues.push({
            severity: "critical",
            category: "SEO",
            message: "Missing H1 Heading",
            recommendation: "Ensure the page has exactly one main <h1> heading tag."
        });
    } else if (headings.h1 > 1) {
        seoScore -= 10;
        issues.push({
            severity: "warning",
            category: "SEO",
            message: `Multiple H1 Headings (${headings.h1} found)`,
            recommendation: "Use only one <h1> tag per page to maintain clear content hierarchy."
        });
    }

    // Image alt text checks
    if (images.missingAlt > 0) {
        accessScore -= Math.min(35, images.missingAlt * 10);
        issues.push({
            severity: images.missingAlt > 3 ? "critical" : "warning",
            category: "Accessibility",
            message: `${images.missingAlt} image(s) missing alt attribute`,
            recommendation: "Add descriptive alt text to all images for screen readers and SEO."
        });
    }

    // Performance checks
    if (loadTime > 5000) {
        perfScore -= 40;
        issues.push({
            severity: "critical",
            category: "Performance",
            message: `Slow load time (${(loadTime / 1000).toFixed(1)}s)`,
            recommendation: "Optimize images, leverage browser caching, and reduce server response time."
        });
    } else if (loadTime > 3000) {
        perfScore -= 20;
        issues.push({
            severity: "warning",
            category: "Performance",
            message: `Moderate load time (${(loadTime / 1000).toFixed(1)}s)`,
            recommendation: "Aim for page load time under 3 seconds to improve user retention."
        });
    }

    // Viewport check
    if (!meta.viewport) {
        bestScore -= 20;
        accessScore -= 20;
        issues.push({
            severity: "critical",
            category: "Best Practices",
            message: "Missing Mobile Viewport Tag",
            recommendation: "Add <meta name='viewport' content='width=device-width, initial-scale=1'>."
        });
    }

    // OpenGraph check
    if (!meta.ogTitle || !meta.ogDescription) {
        bestScore -= 15;
        issues.push({
            severity: "info",
            category: "Social",
            message: "Incomplete Open Graph Metadata",
            recommendation: "Add og:title, og:description, and og:image tags for better social sharing previews."
        });
    }

    // Word count check
    if (wordCount < 300) {
        seoScore -= 15;
        issues.push({
            severity: "warning",
            category: "Content",
            message: `Low Word Count (${wordCount} words)`,
            recommendation: "Expand page content to at least 300-500 words to provide value to search engines."
        });
    }

    // Calculate top keywords
    const words = bodyText
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, "")
        .split(/\s+/)
        .filter(w => w.length > 3 && !["this", "that", "with", "from", "have", "more", "your", "about", "which", "their", "will", "would", "there"].includes(w));

    const counts = {};
    words.forEach(w => { counts[w] = (counts[w] || 0) + 1; });
    const sortedWords = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 10);
    const totalWords = words.length || 1;
    const keywords = sortedWords.map(w => ({
        word: w,
        count: counts[w],
        density: Number(((counts[w] / totalWords) * 100).toFixed(2))
    }));

    // Normalize scores between 10 and 100
    seoScore = Math.max(10, Math.min(100, seoScore));
    perfScore = Math.max(10, Math.min(100, perfScore));
    accessScore = Math.max(10, Math.min(100, accessScore));
    bestScore = Math.max(10, Math.min(100, bestScore));

    const overallScore = Math.round((seoScore * 0.4) + (perfScore * 0.25) + (accessScore * 0.2) + (bestScore * 0.15));

    return {
        overallScore,
        categories: {
            seo: seoScore,
            performance: perfScore,
            accessibility: accessScore,
            bestPractices: bestScore
        },
        keywords,
        issues
    };
}

export async function analyzeSeoData(scrapedData) {
    const prompt = `You are an expert SEO analyst. Analyze the following website data and provide a comprehensive SEO audit.

Website URL: ${scrapedData.url || ''}
Load Time: ${scrapedData.loadTime || 0}ms
Status Code: ${scrapedData.statusCode || 200}
Page Size: ${Math.round((scrapedData.pageSize || 0) / 1024)}KB
Word Count: ${scrapedData.wordCount || 0}

META DATA:
- Title: "${scrapedData.metaData?.title || ''}" (${scrapedData.metaData?.title?.length || 0} chars)
- Description: "${scrapedData.metaData?.description || ''}" (${scrapedData.metaData?.description?.length || 0} chars)
- Canonical: "${scrapedData.metaData?.canonical || ''}"
- Robots: "${scrapedData.metaData?.robots || ''}"
- OG Title: "${scrapedData.metaData?.ogTitle || ''}"
- OG Description: "${scrapedData.metaData?.ogDescription || ''}"
- OG Image: "${scrapedData.metaData?.ogImage || ''}"
- Twitter Card: "${scrapedData.metaData?.twitterCard || ''}"
- Viewport: "${scrapedData.metaData?.viewport || ''}"
- Charset: "${scrapedData.metaData?.charset || ''}"

HEADINGS:
- H1: ${scrapedData.headings?.h1 || 0} (texts: ${JSON.stringify(scrapedData.headings?.h1Texts || [])})
- H2: ${scrapedData.headings?.h2 || 0}
- H3: ${scrapedData.headings?.h3 || 0}
- H4: ${scrapedData.headings?.h4 || 0}
- H5: ${scrapedData.headings?.h5 || 0}
- H6: ${scrapedData.headings?.h6 || 0}

LINKS:
- Internal: ${scrapedData.links?.internal || 0}
- External: ${scrapedData.links?.external || 0}
- Total: ${scrapedData.links?.total || 0}

IMAGES:
- Total: ${scrapedData.images?.total || 0}
- Missing Alt Text: ${scrapedData.images?.missingAlt || 0}
- With Alt Text: ${scrapedData.images?.withAlt || 0}

PAGE CONTENT (first 3000 chars):
${scrapedData.bodyText || ''}

Scoring guidelines:
- Title: 50-60 chars optimal, must exist
- Description: 150-160 chars optimal, must exist
- H1: exactly 1 is ideal
- Images: all should have alt text
- Load time: <3s good, <5s ok, >5s poor
- Page size: <3MB good
- Must have viewport meta, charset, canonical
- OG tags and Twitter cards are important
- Internal linking is good for SEO
- Word count: >300 words for content pages
- Check heading hierarchy

Severity levels must be exactly one of: "critical", "warning", or "info".
Provide 5-15 issues sorted by severity (critical first). Be specific and actionable with recommendations.
Extract top 10 keywords by frequency from the page content.`;

    const modelsToTry = ['gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-2.5-flash'];

    if (ai) {
        for (const modelName of modelsToTry) {
            try {
                const response = await ai.models.generateContent({
                    model: modelName,
                    contents: [{ role: "user", parts: [{ text: prompt }] }],
                    config: {
                        responseMimeType: "application/json",
                        responseSchema: seoAnalysisSchema,
                    }
                });

                let text = response.text;
                if (text) {
                    text = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
                    const analysis = JSON.parse(text);
                    return { success: true, data: analysis };
                }
            } catch (error) {
                console.error(`Gemini model ${modelName} error:`, error.message);
            }
        }
    }

    console.warn("Using fallback rule-based SEO analysis due to Gemini API failure");
    const fallbackData = generateFallbackSeoAnalysis(scrapedData);
    return { success: true, data: fallbackData };
}
