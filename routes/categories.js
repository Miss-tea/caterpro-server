import { Router } from "express";
import { z } from "zod";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
const col = db.collection("categories");
const schema = z.object({ name: z.string().min(2), description: z.string().max(200).optional(), image: z.string().max(500).optional() });

r.get("/", async (req, res) =>
  res.json(await col.find({ isDeleted: { $ne: true } }).sort({ name: 1 }).toArray()));

r.post("/", verifyUser, allow("admin"), async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const result = await col.insertOne({ ...parsed.data, isDeleted: false, createdAt: new Date() });
  res.status(201).json({ id: result.insertedId });
});

r.patch("/:id", verifyUser, allow("admin"), async (req, res) => {
  const parsed = schema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const out = await col.updateOne({ _id: oid(req.params.id) }, { $set: parsed.data });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Category not found" });
});

r.delete("/:id", verifyUser, allow("admin"), async (req, res) => {
  const out = await col.updateOne({ _id: oid(req.params.id) }, { $set: { isDeleted: true } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Category not found" });
});

export default r;
