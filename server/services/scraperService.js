import { chromium } from "playwright-core";
import Browserbase from "@browserbasehq/sdk";

const apiKey = process.env.BROWSERBASE_API_KEY;
let bb = null;
if (apiKey) {
    try {
        bb = new Browserbase({ apiKey });
    } catch (err) {
        console.error("[SCRAPER] Failed to initialize Browserbase SDK:", err.message);
    }
}

async function scrapeUrlWithFetch(url) {
    const startTime = Date.now();
    try {
        const res = await fetch(url, {
            headers: {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            },
            signal: AbortSignal.timeout(15000)
        });
        const loadTime = Date.now() - startTime;
        const html = await res.text();
        const statusCode = res.status;

        const getMeta = (name) => {
            const match = html.match(new RegExp(`<meta[^>]*?(?:name|property)=["']${name}["'][^>]*?content=["']([^"']*)["']`, 'i')) ||
                html.match(new RegExp(`<meta[^>]*?content=["']([^"']*)["'][^>]*?(?:name|property)=["']${name}["']`, 'i'));
            return match ? match[1] : "";
        };

        const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
        const title = titleMatch ? titleMatch[1].trim() : "";

        const description = getMeta("description");
        const canonicalMatch = html.match(/<link[^>]*?rel=["']canonical["'][^>]*?href=["']([^"']*)["']/i);
        const canonical = canonicalMatch ? canonicalMatch[1] : "";
        const robots = getMeta("robots");
        const ogTitle = getMeta("og:title");
        const ogDescription = getMeta("og:description");
        const ogImage = getMeta("og:image");
        const twitterCard = getMeta("twitter:card");
        const viewport = getMeta("viewport");

        const charsetMatch = html.match(/<meta[^>]*?charset=["']?([^"'\s/>]+)["']?/i);
        const charset = charsetMatch ? charsetMatch[1] : "";

        const countTag = (tag) => (html.match(new RegExp(`<${tag}[^>]*>`, 'gi')) || []).length;
        const h1Matches = Array.from(html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/gi)).map(m => m[1].replace(/<[^>]+>/g, '').trim());

        const headings = {
            h1: h1Matches.length,
            h2: countTag("h2"),
            h3: countTag("h3"),
            h4: countTag("h4"),
            h5: countTag("h5"),
            h6: countTag("h6"),
            h1Texts: h1Matches
        };

        const linkMatches = Array.from(html.matchAll(/<a[^>]+href=["']([^"']+)["']/gi));
        let internalLink = 0;
        let externalLink = 0;
        let currentHost = "";
        try {
            currentHost = new URL(url).hostname;
        } catch { }

        linkMatches.forEach(m => {
            try {
                const href = m[1];
                if (href.startsWith("mailto:") || href.startsWith("tel:")) return;
                const linkUrl = new URL(href, url);
                if (linkUrl.hostname === currentHost) internalLink++;
                else externalLink++;
            } catch { }
        });

        const imgMatches = Array.from(html.matchAll(/<img[^>]*>/gi));
        let missingAlt = 0;
        imgMatches.forEach(img => {
            if (!/alt=["'][^"']+["']/i.test(img[0])) {
                missingAlt++;
            }
        });

        const cleanBody = html.replace(/<script[\s\S]*?<\/script>/gi, '')
            .replace(/<style[\s\S]*?<\/style>/gi, '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

        const wordCount = cleanBody.split(/\s+/).filter(w => w.length > 0).length;
        const pageSize = html.length;

        return {
            success: true,
            data: {
                metaData: {
                    title,
                    description,
                    canonical,
                    robots,
                    ogTitle,
                    ogDescription,
                    ogImage,
                    twitterCard,
                    viewport,
                    charset
                },
                headings,
                links: {
                    internal: internalLink,
                    external: externalLink,
                    total: linkMatches.length
                },
                images: {
                    total: imgMatches.length,
                    missingAlt,
                    withAlt: imgMatches.length - missingAlt
                },
                wordCount,
                pageSize,
                bodyText: cleanBody.substring(0, 3000),
                loadTime,
                statusCode,
                url
            }
        };
    } catch (err) {
        console.error("[SCRAPER] Fetch fallback failed:", err.message);
        return {
            success: false,
            error: err.message
        };
    }
}

export async function scrapeUrl(url) {
    let browser = null;
    if (bb) {
        try {
            const session = await bb.sessions.create({ browserSettings: { blockAds: true } });
            browser = await chromium.connectOverCDP(session.connectUrl);

            const defaultContext = browser.contexts()[0];
            const page = defaultContext.pages()[0];

            page.setDefaultNavigationTimeout(30000);

            const startTime = Date.now();
            let response;
            try {
                response = await page.goto(url, { waitUntil: "domcontentloaded" });
            } catch (navError) {
                await browser.close().catch(() => { });
                browser = null;
                console.warn("[SCRAPER] Navigation failed, attempting fetch fallback:", navError.message);
                return await scrapeUrlWithFetch(url);
            }

            const loadTime = Date.now() - startTime;
            await page.waitForTimeout(2000);

            // Extract all sec-relevant data from the rendered page
            const scrapedData = await page.evaluate(() => {
                const getMeta = (name) => {
                    const el = document.querySelector(`meta[name="${name}"]`) || document.querySelector(`meta[property="${name}"]`);
                    return el ? el.getAttribute("content") || "" : "";
                };
                const title = document.title || "";
                const description = getMeta("description");
                const canonical = document.querySelector('link[rel="canonical"]')?.href || "";
                const robots = getMeta("robots");
                const ogTitle = getMeta("og:title");
                const ogDescription = getMeta("og:description");
                const ogImage = getMeta("og:image");
                const twitterCard = getMeta("twitter:card");
                const viewport = getMeta("viewport");
                const charsetMeta = document.querySelector('meta[charset]');
                const charset = charsetMeta ? charsetMeta.getAttribute("charset") || "" : "";

                const h1Elements = document.querySelectorAll("h1");
                const h1Texts = Array.from(h1Elements).map((el) => el.textContent?.trim() || "");
                const headings = {
                    h1: document.querySelectorAll("h1").length,
                    h2: document.querySelectorAll("h2").length,
                    h3: document.querySelectorAll("h3").length,
                    h4: document.querySelectorAll("h4").length,
                    h5: document.querySelectorAll("h5").length,
                    h6: document.querySelectorAll("h6").length,
                    h1Texts,
                };

                const allLinks = Array.from(document.querySelectorAll("a[href]"));
                const currentHost = window.location.hostname;
                let internalLink = 0;
                let externalLink = 0;
                allLinks.forEach((links) => {
                    try {
                        const href = links.href;
                        if (href.startsWith("mailto:") || href.startsWith("tel:")) return;
                        const linkUrl = new URL(href);
                        if (linkUrl.hostname === currentHost) internalLink++;
                        else externalLink++;
                    } catch (error) {

                    }
                });
                const allImages = Array.from(document.querySelectorAll("img"));
                const missingAlt = allImages.filter((img) => !img.alt || img.alt.trim() === "").length;
                const bodyText = document.body?.innerText || "";
                const wordCount = bodyText.split(/\s+/).filter((w) => w.length > 0).length;
                const pageSize = document.documentElement.outerHTML.length;

                return {
                    metaData: {
                        title,
                        description,
                        canonical,
                        robots,
                        ogTitle,
                        ogDescription,
                        ogImage,
                        twitterCard,
                        viewport,
                        charset
                    },
                    headings,
                    links: {
                        internal: internalLink,
                        external: externalLink,
                        total: allLinks.length
                    },

                    images: {
                        total: allImages.length,
                        missingAlt,
                        withAlt: allImages.length - missingAlt
                    },
                    wordCount,
                    pageSize,
                    bodyText: bodyText.substring(0, 3000)
                };
            });

            const statusCode = response?.status() || 0;
            await page.close();
            await browser.close();

            return {
                success: true,
                data: { ...scrapedData, loadTime, statusCode, url }
            };

        } catch (error) {
            console.error("[SCRAPER] Playwright session failed, trying fetch fallback:", error.message);
            if (browser) {
                try {
                    await browser.close();
                } catch (error) {
                    console.error("[SCRAPER] Browser session close failed:", error.message);
                }
            }
        }
    }

    console.warn("[SCRAPER] Attempting fetch fallback scraper for:", url);
    return await scrapeUrlWithFetch(url);
}