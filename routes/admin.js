import { Router } from "express";
import { z } from "zod";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
r.use(verifyUser, allow("admin"));

r.get("/users", async (req, res) =>
  res.json(await db.collection("user").find({}).sort({ createdAt: -1 }).toArray()));

r.patch("/users/:id/role", async (req, res) => {
  const parsed = z.object({ role: z.enum(["customer", "manager", "admin"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  if (req.params.id === req.user.id) return res.status(400).json({ message: "You cannot change your own role" });
  const { role } = parsed.data;
  const users = db.collection("user");
  const user = await users.findOne({ _id: oid(req.params.id) });
  if (!user) return res.status(404).json({ message: "User not found" });
  await users.updateOne({ _id: user._id }, { $set: { role, updatedAt: new Date() } });
  // Packages stay public only while their owner is an active manager.
  await db.collection("packages").updateMany(
    { managerId: req.params.id },
    { $set: { managerActive: role === "manager" && user.status !== "inactive" } });
  res.json({ ok: true });
});

r.patch("/users/:id/status", async (req, res) => {
  const parsed = z.object({ status: z.enum(["active", "inactive"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const userId = oid(req.params.id);
  const out = await db.collection("user").updateOne({ _id: userId }, { $set: { status: parsed.data.status } });
  if (!out.modifiedCount) return res.status(404).json({ message: "User not found" });
  await db.collection("packages").updateMany(
    { managerId: req.params.id },
    { $set: { managerActive: parsed.data.status === "active" } });
  res.json({ ok: true });
});

r.get("/packages", async (req, res) =>
  res.json(await db.collection("packages").find({ isDeleted: { $ne: true } }).sort({ createdAt: -1 }).toArray()));

const packageEdit = z.object({
  name: z.string().min(2).optional(),
  description: z.string().max(2000).optional(),
  pricePerPerson: z.number().positive().optional(),
  adminHidden: z.boolean().optional(),
});

r.patch("/packages/:id", async (req, res) => {
  const parsed = packageEdit.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const out = await db.collection("packages").updateOne(
    { _id: oid(req.params.id), isDeleted: { $ne: true } }, { $set: { ...parsed.data, updatedAt: new Date() } });
  out.matchedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Package not found" });
});

r.delete("/packages/:id", async (req, res) => {
  const out = await db.collection("packages").updateOne(
    { _id: oid(req.params.id), isDeleted: { $ne: true } }, { $set: { isDeleted: true, deletedAt: new Date() } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Package not found" });
});

r.patch("/bookings/:id/cancel", async (req, res) => {
  const col = db.collection("bookings");
  const b = await col.findOne({ _id: oid(req.params.id) });
  if (!b || ["completed", "cancelled", "rejected"].includes(b.status))
    return res.status(400).json({ message: "This booking cannot be cancelled" });
  await col.updateOne({ _id: b._id }, { $set: { status: "cancelled", cancelledByAdmin: true } });
  await db.collection("notifications").insertMany([b.customerId, b.managerId].map((userId) => ({
    userId, text: `An admin cancelled the ${b.eventType} booking`, read: false, createdAt: new Date(),
  })));
  res.json({ ok: true });
});

r.get("/bookings", async (req, res) =>
  res.json(await db.collection("bookings").find({}).sort({ createdAt: -1 }).toArray()));

r.get("/issues", async (req, res) =>
  res.json(await db.collection("issues").find({}).sort({ createdAt: -1 }).toArray()));

r.patch("/issues/:id", async (req, res) => {
  const parsed = z.object({ status: z.enum(["open", "reviewing", "resolved"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const out = await db.collection("issues").updateOne({ _id: oid(req.params.id) }, { $set: { status: parsed.data.status } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Issue not found" });
});

r.get("/transactions", async (req, res) =>
  res.json(await db.collection("payments").find({}).sort({ createdAt: -1 }).toArray()));

export default r;
