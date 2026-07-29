/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { SearchIcon, GlobeIcon, FileSearchIcon, BrainIcon, CheckCircleIcon, AlertCircle, Loader2, ArrowRightIcon } from "lucide-react";
import { useApp } from "../context/AppContext";

const STEPS = [
    { icon: <GlobeIcon size={22} />, label: "Connecting to browser", desc: "Creating cloud browser session..." },
    { icon: <FileSearchIcon size={22} />, label: "Scanning website", desc: "Extracting meta tags, links, images..." },
    { icon: <BrainIcon size={22} />, label: "AI Analysis", desc: "Gemini is analyzing your SEO data..." },
    { icon: <CheckCircleIcon size={22} />, label: "Report Ready", desc: "Your SEO report is complete!" },
];

export default function Analyze() {
    const { api } = useApp();

    const [url, setUrl] = useState("");
    const [analyzing, setAnalyzing] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const [error, setError] = useState("");
    const [searchParams] = useSearchParams();
    const pollRef = useRef<any>(null);

    const navigate = useNavigate();

    const handleAnalyze = async (submitUrl?: string) => {
        const targetUrl = submitUrl || url;
        if (!targetUrl.trim()) return;

        setError("");
        setAnalyzing(true);
        setCurrentStep(0);

        try {
            // Step 0: connecting
            setCurrentStep(0)

            const res = await api.post('/api/analysis/analyze', {
                url: targetUrl.startsWith("http") ? targetUrl : `https://${targetUrl}`
            })

            if(!res.data.success){
                throw new Error(res.data.message);
            }

            const id = res.data.analysisId;

            // Step 1: Scanning
            setCurrentStep(1)

            // Poll for completion
            let attempts = 0;
            const maxAttempts = 60; //2 minutes max

            pollRef.current = setInterval(async ()=> {
                    attempts ++;
                    if (attempts > maxAttempts) {
                        if(pollRef.current) clearInterval(pollRef.current)
                            setError("Analysis is taking longer than expected. Check your history later.")
                        setAnalyzing(false)
                        return
                    }

                    try {
                        const check = await api.get(`/api/analysis/${id}`);
                        const analysis = check.data.analysis;

                        if(analysis.status === "completed") {
                            if(pollRef.current) clearInterval(pollRef.current)
                                setCurrentStep(3)
                            setTimeout(()=> navigate(`/report/${id}`), 1000)
                        }else if(analysis.status === "failed") {
                            if(pollRef.current) clearInterval(pollRef.current)
                                setError(analysis.errorMessage || "Analysis failed. Please try again.")
                            setAnalyzing(false)
                        } else {
                             // Still processing - advance visual stops
                            if(attempts > 5) setCurrentStep(2)
                        }
                    } catch {
                       // Ignore polling errors
                    }

            }, 1000)

        } catch (err: any) {
            setError(err.response?.data?.message || err.message || "Failed to start analysis");
            setAnalyzing(false)
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        handleAnalyze();
    };

    useEffect(() => {
        const prefillUrl = searchParams.get("url");
        if (prefillUrl) {
            (() => setUrl(prefillUrl))();
            // Auto-start if URL is provided
            setTimeout(() => handleAnalyze(prefillUrl), 500);
        }

        return () => {
            if (pollRef.current) clearInterval(pollRef.current);
        };
    }, []);

    return (
        <div className="bg-background pt-16 md:pt-24 min-h-screen">
            <div className="mx-auto px-4 py-12 max-w-3xl">
                {!analyzing ? (
                    <div>
                        <div className="mt-24 mb-10 text-center">
                            <h1 className="mb-3 font-medium text-foreground text-3xl sm:text-4xl">
                                Analyze <span className="gradient-text">Any Website</span>
                            </h1>
                            <p className="text-muted-foreground">Enter a URL to get a comprehensive AI-powered SEO audit report.</p>
                        </div>

                        {error && (
                            <div className="flex items-center gap-2 mx-auto mb-6 px-4 py-3 rounded-xl max-w-xl text-sm severity-critical">
                                <AlertCircle size={18} className="shrink-0" />
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="mx-auto max-w-xl">
                            <div className="flex items-center gap-2 p-1.5 px-2 border border-primary/20 rounded-full">
                                <div className="flex flex-1 items-center gap-3 px-3">
                                    <SearchIcon size={20} className="text-muted-foreground shrink-0" />
                                    <input
                                        type="text"
                                        value={url}
                                        onChange={(e) => setUrl(e.target.value)}
                                        placeholder="Enter website URL (e.g., example.com)"
                                        className="bg-transparent py-3 outline-none w-full text-foreground text-base placeholder-muted-foreground"
                                        id="analyze-url-input"
                                        autoFocus
                                    />
                                </div>
                                <button type="submit" className="flex items-center gap-2 bg-primary hover:opacity-90 px-6 py-3 rounded-full text-primary-foreground text-sm transition-opacity shrink-0" id="analyze-submit-btn" style={{ color: "var(--background)" }}>
                                    Analyze <ArrowRightIcon className="size-4 text-background shrink-0" />
                                </button>
                            </div>
                        </form>

                        <div className="mt-6 text-muted-foreground text-sm text-center">
                            Examples:{" "}
                            {["github.com", "stripe.com", "vercel.com"].map((ex, i) => (
                                <span key={ex}>
                                    <button
                                        onClick={() => {
                                            setUrl(ex);
                                        }}
                                        className="text-primary hover:underline"
                                    >
                                        {ex}
                                    </button>
                                    {i < 2 ? ", " : ""}
                                </span>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div>
                        {/* Analyzing State */}
                        <div className="mb-12 text-center">
                            <h2 className="font-medium text-foreground text-2xl">Analyzing Your Website</h2>
                            <div className="flex justify-center items-center gap-2 mt-2">
                                <Loader2 size={16} className="mt-0.5 text-primary/60 animate-spin" />
                                <p className="text-muted-foreground sm:text-lg">{url}</p>
                            </div>
                        </div>

                        {/* Progress Steps */}
                        <div className="space-y-4 mx-auto max-w-md">
                            {STEPS.map((step, i) => {
                                const isComplete = i < currentStep;
                                const isCurrent = i === currentStep;
                                const isPending = i > currentStep;

                                return (
                                    <div key={step.label} className={`flex items-center gap-4 p-4 rounded-xl transition-all ${isCurrent ? "glass-strong border-primary/30" : isComplete ? "glass opacity-60" : "glass opacity-30"}`}>
                                        <div
                                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${isComplete ? "bg-success/15 text-success" : isCurrent ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                                            style={isCurrent ? { color: "var(--background)" } : {}}
                                        >
                                            {isComplete ? <CheckCircleIcon size={20} /> : step.icon}
                                        </div>
                                        <div className="flex-1">
                                            <p className={`text-sm font-medium ${isPending ? "text-muted-foreground" : "text-foreground"}`}>{step.label}</p>
                                            <p className="text-muted-foreground text-xs">{step.desc}</p>
                                        </div>
                                        {isCurrent && <div className="border-2 border-primary border-t-transparent rounded-full w-5 h-5 animate-spin shrink-0" />}
                                    </div>
                                );
                            })}
                        </div>

                        <p className="mt-8 text-muted-foreground text-xs text-center">This may take 15-30 seconds depending on the website.</p>
                    </div>
                )}
            </div>
        </div>
    );
}
