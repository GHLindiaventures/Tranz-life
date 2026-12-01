// Vercel runs every /api request here (vercel.json rewrites /api/* to /api). The API itself lives in backend/.
import { createHandler } from '../backend/src/serverless.js';

export default createHandler();
