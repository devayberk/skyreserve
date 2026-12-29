import { Router } from "express";
import { prisma } from "../config/database";

const router = Router();

router.get("/airports", async (_req, res) => {
  try {
    const airports = await prisma.airport.findMany({
      orderBy: { city: "asc" }
    });

    res.json({
      success: true,
      count: airports.length,
      data: airports
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve airports"
    });
  }
});

router.get("/airlines", async (_req, res) => {
  try {
    const airlines = await prisma.airline.findMany({
      orderBy: { name: "asc" }
    });

    res.json({
      success: true,
      count: airlines.length,
      data: airlines
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve airlines"
    });
  }
});

router.get("/aircraft", async (_req, res) => {
  try {
    const aircraft = await prisma.aircraft.findMany({
      orderBy: { model: "asc" }
    });

    res.json({
      success: true,
      count: aircraft.length,
      data: aircraft
    });
  } catch {
    res.status(500).json({
      success: false,
      message: "Unable to retrieve aircraft"
    });
  }
});

export default router;
