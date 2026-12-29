import { Router } from "express";
import { register } from "../controllers/auth.controller";
import { login } from "../controllers/login.controller";
import { getProfile } from "../controllers/profile.controller";
import { authenticate } from "../middlewares/auth.middleware";
import { rateLimitByAddress, rateLimitByUser } from "../middlewares/rate-limit.middleware";
import { refresh, logout } from "../controllers/session.controller";
import { forgot, reset } from "../controllers/password.controller";
import { verify, resend } from "../controllers/verification.controller";
import { change } from "../controllers/change-password.controller";

const router = Router();

router.post("/register", rateLimitByAddress("register"), register);
router.post("/login", rateLimitByAddress("login"), login);
router.get("/me", authenticate, getProfile);
router.post("/refresh", rateLimitByAddress("refresh"), refresh);
router.post("/logout", authenticate, logout);

router.post("/forgot-password", rateLimitByAddress("forgot-password"), forgot);
router.post("/reset-password", rateLimitByAddress("reset-password"), reset);

router.post("/verify-email", rateLimitByAddress("verify-email"), verify);
router.post("/resend-verification", authenticate, rateLimitByUser("resend-verification"), resend);

router.post("/change-password", authenticate, rateLimitByUser("change-password"), change);

export default router;
