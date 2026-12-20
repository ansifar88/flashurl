import { Router } from "express";
import { registerController } from "../controllers/user.controller";
import {
  changePasswordController,
  deleteAccountController,
  listSessionsController,
  profileController,
  revokeSessionController,
  updateProfileController,
} from "../controllers/profile.controller";

import { registerSchema } from "../validators/register.schema";
import {
  changePasswordSchema,
  deleteAccountSchema,
  updateProfileSchema,
} from "../validators/account.schemas";
import { validateRequest } from "../../../middleware/validate-request";
import { authenticate } from "../../../middleware/authenticate";

const router = Router();

router.post(
  "/register",
  validateRequest(registerSchema),
  registerController,
);

router.get("/me", authenticate, profileController);
router.patch(
  "/me",
  authenticate,
  validateRequest(updateProfileSchema),
  updateProfileController,
);
router.post(
  "/me/password",
  authenticate,
  validateRequest(changePasswordSchema),
  changePasswordController,
);
router.get("/me/sessions", authenticate, listSessionsController);
router.delete("/me/sessions/:sessionId", authenticate, revokeSessionController);
router.delete(
  "/me",
  authenticate,
  validateRequest(deleteAccountSchema),
  deleteAccountController,
);

export { router as userRouter };
