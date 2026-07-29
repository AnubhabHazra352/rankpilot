import cron from "node-cron";
import { keywordTracking } from "../services/keywordTrackingServices.js";

export function startRankTrackingCron(){
    cron.schedule("0 6 * * *", async () => {// 0-> MIN, 6 -> hours, * -> day, *-> month, * -> week
        console.log("Starting daily rank tracking...")

        try {
            const activeTrackings = await KeywordTracking.find({active: true})
            for(const tracking of activeTrackings){
                tracking.status = "checking";
                await tracking.save( )

                const result = await keywordTracking (tracking)
                //Delay betwwon checks to avoid  rate limiting
                await new Promise((r) => setTimeout(r, 10000 + Math.random() * 5000))
            }
        } catch (error) {
            console.error("[CRON] Rank tracking cron error:", error.message);
        }
    })
    console.log("Rank tracking cron job scheduled")
}