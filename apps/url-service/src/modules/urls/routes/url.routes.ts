import { Router } from "express";
import {
  handleBulkDeleteUrls,
  handleCheckAliasAvailability,
  handleCreateUrl,
  handleDeleteUrl,
  handleExportUrls,
  handleGetUrl,
  handleGetUrlQrCode,
  handleGetUserUrls,
  handleRestoreUrl,
  handleUpdateUrl,
} from "../controllers/url.controller";
import { optionalAuthenticate } from "../../../middleware/optional-authenticate";
import { authenticate } from "../../../middleware/authenticate";

const router = Router();

router.get("/availability", authenticate, handleCheckAliasAvailability);
router.post("/bulk-delete", authenticate, handleBulkDeleteUrls);
router.get("/export", authenticate, handleExportUrls);

router.post("/", optionalAuthenticate, handleCreateUrl);
router.get("/", authenticate, handleGetUserUrls);

router.get("/:shortCode/qr", authenticate, handleGetUrlQrCode);
router.post("/:shortCode/restore", authenticate, handleRestoreUrl);
router.get("/:shortCode", handleGetUrl);
router.patch("/:shortCode", authenticate, handleUpdateUrl);
router.delete("/:shortCode", authenticate, handleDeleteUrl);

export { router as urlRouter };
