import { Router } from "express";
import { z } from "zod";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
const col = db.collection("reviews");
const schema = z.object({
  bookingId: z.string(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10, "Write at least 10 characters").max(500),
});

r.get("/", async (req, res) =>
  res.json(await col.find({}, { projection: { _id: 1, customerName: 1, packageName: 1, rating: 1, comment: 1 } })
    .sort({ createdAt: -1 }).limit(6).toArray()));

r.post("/", verifyUser, allow("customer"), async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const { bookingId, rating, comment } = parsed.data;
  const booking = await db.collection("bookings").findOne({ _id: oid(bookingId), customerId: req.user.id, status: "completed" });
  if (!booking) return res.status(400).json({ message: "Only completed bookings can be reviewed" });
  // Using the booking id as _id allows exactly one review per booking.
  try {
    await col.insertOne({ _id: booking._id, customerId: req.user.id, customerName: req.user.name,
      managerId: booking.managerId, packageName: booking.packageSnapshot.name, rating, comment, createdAt: new Date() });
  } catch (e) {
    if (e.code === 11000) return res.status(409).json({ message: "You already reviewed this booking" });
    throw e;
  }
  res.status(201).json({ ok: true });
});

export default r;
