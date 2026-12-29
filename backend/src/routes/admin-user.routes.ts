import { logger } from "../utils/logger";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../config/database";
import { BookingError } from "../services/reservation.service";

const router = Router();

const statusSchema = z.object({
  disabled: z.boolean()
}).strict();

router.patch("/:userId/status", async (req, res) => {
  const id = z.string().uuid().safeParse(req.params.userId);
  const result = statusSchema.safeParse(req.body);

  if (!id.success || !result.success) {
    res.status(400).json({
      success: false,
      message: "Invalid user status data"
    });
    return;
  }

  try {
    const data = await prisma.$transaction(async tx => {
      const target = await tx.user.findUnique({
        where: { id: id.data }
      });

      if (!target) {
        throw new BookingError(404, "User not found");
      }

      if (target.role === "ADMIN") {
        throw new BookingError(
          403, "Admin accounts cannot be disabled here"
        );
      }

      const updated = await tx.user.updateMany({
        where: {
          id: target.id,
          role: "USER"
        },
        data: {
          disabledAt: result.data.disabled
            ? new Date()
            : null
        }
      });

      if (updated.count !== 1) {
        throw new BookingError(409, "User status has changed");
      }

      let revokedSessions = 0;

      if (result.data.disabled) {
        const sessions = await tx.session.updateMany({
          where: {
            userId: target.id,
            revokedAt: null
          },
          data: {
            revokedAt: new Date()
          }
        });

        revokedSessions = sessions.count;
      }

      const user = await tx.user.findUniqueOrThrow({
        where: { id: target.id },
        select: {
          id: true,
          email: true,
          role: true,
          disabledAt: true
        }
      });

      return { user, revokedSessions };
    });

    res.json({
      success: true,
      message: result.data.disabled
        ? "User account disabled"
        : "User account enabled",
      data
    });

  } catch (error) {
    if (error instanceof BookingError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message
      });
      return;
    }

    logger.error("admin.user_status_failed");

    res.status(500).json({
      success: false,
      message: "Unable to update user status"
    });
  }
});

export default router;
