import { Router } from "express";

import { loginController } from "../controllers/auth.controller";
import { refreshController } from "../controllers/refresh.controller";
import { logoutController } from "../controllers/logout.controller";
import {
  forgotPasswordController,
  logoutAllController,
  resendVerificationController,
  resetPasswordController,
  verifyEmailController,
} from "../controllers/account-security.controller";

import { loginSchema } from "../validators/login.schema";
import {
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "../validators/auth.schemas";
import { validateRequest } from "../../../middleware/validate-request";
import { authenticate } from "../../../middleware/authenticate";

const router = Router();

router.post("/login", validateRequest(loginSchema), loginController);
router.post("/logout", logoutController);
router.post("/logout-all", authenticate, logoutAllController);
router.post("/refresh", refreshController);

router.post(
  "/forgot-password",
  validateRequest(forgotPasswordSchema),
  forgotPasswordController,
);
router.post(
  "/reset-password",
  validateRequest(resetPasswordSchema),
  resetPasswordController,
);
router.post(
  "/verify-email",
  validateRequest(verifyEmailSchema),
  verifyEmailController,
);
router.post(
  "/resend-verification",
  authenticate,
  resendVerificationController,
);

export { router as authRouter };
