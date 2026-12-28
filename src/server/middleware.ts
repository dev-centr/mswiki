import type { StartMiddleware } from "@solidjs/vite-plugin";
import { handleApiRequest } from "./api.ts";

const middleware: StartMiddleware = async (event, next) => {
  const apiRes = await handleApiRequest(event.request);
  if (apiRes) return apiRes;
  return next();
};

export default middleware;
