import { Router } from "express";
import { db, oid } from "../db.js";
import { verifyUser } from "../middleware/auth.js";

const r = Router();
r.use(verifyUser);

r.get("/", async (req, res) =>
  res.json(await db.collection("notifications").find({ userId: req.user.id }).sort({ createdAt: -1 }).toArray()));

r.patch("/:id/read", async (req, res) => {
  const out = await db.collection("notifications").updateOne(
    { _id: oid(req.params.id), userId: req.user.id },
    { $set: { read: true } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Notification not found" });
});

export default r;
