import express from "express";
import auth from "../middelware/auth.js";
import { analyzeUrl, deleteAnalyses, getAnalyses, getAnalysis } from "../controllers/analysisController.js";

const analysisRouter = express.Router();

analysisRouter.post('/analyze', auth, analyzeUrl);
analysisRouter.get('/list', auth, getAnalyses);
analysisRouter.get('/:id', auth, getAnalysis);
analysisRouter.delete('/:id', auth, deleteAnalyses);


export default analysisRouter;