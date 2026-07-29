import 'dotenv/config';
import { analyzeSeoData } from './services/geminiServices.js';
import { scrapeUrl } from './services/scraperService.js';

async function test() {
    console.log("Testing Scraper...");
    try {
        const scrapeRes = await scrapeUrl("https://example.com");
        console.log("Scrape result success:", scrapeRes?.success);
        if (!scrapeRes?.success) {
            console.log("Scrape error:", scrapeRes?.error);
        } else {
            console.log("Testing Gemini AI...");
            const aiRes = await analyzeSeoData(scrapeRes.data);
            console.log("AI result:", aiRes);
        }
    } catch (err) {
        console.error("Test threw error:", err);
    }
}

test();
