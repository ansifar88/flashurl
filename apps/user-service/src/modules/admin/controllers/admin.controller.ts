import type { Request, Response, NextFunction } from "express";
import {
  createPaginatedResponse,
  createSuccessResponse,
} from "@flashurl/contracts";
import { AppError, ErrorCode } from "@flashurl/errors";
import {
  getAdminActivityLogs,
  getAdminUserById,
  getAdminUsersList,
  getUsersBatchSummary,
  getUsersOverview,
  recordAdminAuditEvent,
  setAdminUserStatus,
  updateUserStatusBodySchema,
  type AdminActor,
} from "../services/admin.service";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getAdminActor(res: Response): AdminActor {
  const actor = res.locals.adminUser as AdminActor | undefined;
  if (!actor || typeof actor.id !== "string") {
    throw new AppError(ErrorCode.UNAUTHORIZED);
  }
  return actor;
}

export async function listUsersController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminUsersList(req.query);
    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Platform users retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUserDetailController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = String(req.params.id ?? "");
    if (!UUID_REGEX.test(userId)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid user ID");
    }

    const user = await getAdminUserById(userId);
    res
      .status(200)
      .json(createSuccessResponse("User details retrieved successfully", user));
  } catch (error) {
    next(error);
  }
}

export async function updateUserStatusController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = String(req.params.id ?? "");
    if (!UUID_REGEX.test(userId)) {
      throw new AppError(ErrorCode.VALIDATION_ERROR, "Invalid user ID");
    }

    const parsed = updateUserStatusBodySchema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(
        ErrorCode.VALIDATION_ERROR,
        parsed.error.issues[0]?.message,
      );
    }

    const actor = getAdminActor(res);
    const updated = await setAdminUserStatus(
      userId,
      parsed.data.isActive,
      actor,
    );

    res
      .status(200)
      .json(
        createSuccessResponse("User account status updated", updated),
      );
  } catch (error) {
    next(error);
  }
}

export async function getUsersOverviewController(
  _req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const stats = await getUsersOverview();
    res
      .status(200)
      .json(
        createSuccessResponse("User overview retrieved successfully", stats),
      );
  } catch (error) {
    next(error);
  }
}

export async function listActivityController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await getAdminActivityLogs(req.query);
    res
      .status(200)
      .json(
        createPaginatedResponse(
          "Audit activity retrieved successfully",
          result.data,
          result.pagination,
        ),
      );
  } catch (error) {
    next(error);
  }
}

export async function createAuditLogInternalController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const actor = getAdminActor(res);
    const created = await recordAdminAuditEvent(actor, req.body);
    res
      .status(201)
      .json(createSuccessResponse("Audit event recorded", created));
  } catch (error) {
    next(error);
  }
}

export async function getUsersBatchSummaryController(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const rawIds = typeof req.query.ids === "string" ? req.query.ids : "";
    const summary = await getUsersBatchSummary(rawIds);
    res
      .status(200)
      .json(createSuccessResponse("User summary batch retrieved", summary));
  } catch (error) {
    next(error);
  }
}
