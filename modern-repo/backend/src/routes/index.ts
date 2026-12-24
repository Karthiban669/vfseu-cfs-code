import { Router, type NextFunction, type Request, type Response } from "express";
import { getCaptcha } from "../controllers/getCaptcha.js";
import { getCity } from "../controllers/getCity.js";
import { formSubmission } from "../controllers/formSubmission.js";
import { getCountry } from "../controllers/getCountry.js";
import { getLanguageStrings } from "../controllers/getLanguageStrings.js";
import { getReason } from "../controllers/getReason.js";
import { getSession } from "../controllers/getSession.js";
import { iamLive } from "../controllers/iamLive.js";
import { piiNlp } from "../controllers/piiNlp.js";
import { corsAndSecurityHeaders } from "../middleware/cors.js";
import { hostAllowList } from "../middleware/hostAllowList.js";
import { readJsonBody } from "../middleware/readJsonBody.js";

// API routes, mounted under API_BASE_PATH. Paths are the legacy endpoint folders
// (case-sensitive, trailing slash as called by the client). Legacy scripts never check
// the method (appendix §0.9), so every method reaches the pipeline; clients use POST.
// Pipeline order per legacy conn.php: cors.php → enforceAllowedHost → readJsonBody → endpoint.
export const apiRouter = Router({ caseSensitive: true });

type Handler = (req: Request, res: Response) => Promise<void>;

function endpoint(name: string, handler: Handler): void {
  apiRouter.all(
    `/${name}/`,
    corsAndSecurityHeaders,
    hostAllowList(name),
    ...readJsonBody,
    (req: Request, res: Response, next: NextFunction) => {
      handler(req, res).catch(next);
    },
  );
}

endpoint("getSession", getSession); // FND-02, EP-01
endpoint("IamLive", iamLive); // FND-03
endpoint("getCaptcha", getCaptcha); // FND-04
endpoint("getLanguageStrings", getLanguageStrings); // FND-05
endpoint("GetCountry", getCountry); // FND-06
endpoint("GetCity", getCity); // FND-07
endpoint("getReason", getReason); // FND-08
endpoint("formSubmission", formSubmission); // FORM-01..03
endpoint("pii-nlp", piiNlp); // FORM-04
