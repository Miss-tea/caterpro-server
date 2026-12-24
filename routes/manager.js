import { Router } from "express";
import { z } from "zod";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
const col = db.collection("packages");
const menuItem = z.object({
  name: z.string().min(1),
  image: z.string().optional(),
  description: z.string().optional(),
  foodCategory: z.string().min(1),
});
const packageSchema = z.object({
  name: z.string().min(2),
  description: z.string().optional(),
  category: z.string().min(1),
  pricePerPerson: z.number().positive(),
  minGuests: z.number().int().positive(),
  image: z.string().optional(),
  menu: z.array(menuItem).min(1),
  published: z.boolean().optional().default(false),
});

r.use(verifyUser, allow("manager"));

r.post("/packages", async (req, res) => {
  const parsed = packageSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const result = await col.insertOne({
    ...parsed.data,
    managerId: req.user.id,
    managerActive: req.user.status !== "inactive",
    isDeleted: false,
    createdAt: new Date(),
  });
  res.status(201).json({ id: result.insertedId });
});

r.get("/packages", async (req, res) =>
  res.json(await col.find({ managerId: req.user.id, isDeleted: { $ne: true } }).sort({ createdAt: -1 }).toArray()));

r.patch("/packages/:id", async (req, res) => {
  const parsed = packageSchema.partial().safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const out = await col.updateOne(
    { _id: oid(req.params.id), managerId: req.user.id, isDeleted: { $ne: true } },
    { $set: { ...parsed.data, updatedAt: new Date() } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Package not found" });
});

r.delete("/packages/:id", async (req, res) => {
  const out = await col.updateOne(
    { _id: oid(req.params.id), managerId: req.user.id, isDeleted: { $ne: true } },
    { $set: { isDeleted: true, deletedAt: new Date() } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(404).json({ message: "Package not found" });
});

const profileSchema = z.object({
  businessName: z.string().max(100).optional(),
  businessDescription: z.string().max(1000).optional(),
  businessAddress: z.string().max(200).optional(),
  businessImage: z.string().max(500).optional(),
});

r.get("/profile", (req, res) => {
  const { businessName = "", businessDescription = "", businessAddress = "", businessImage = "" } = req.user;
  res.json({ businessName, businessDescription, businessAddress, businessImage });
});

r.patch("/profile", async (req, res) => {
  const parsed = profileSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  await db.collection("user").updateOne({ _id: oid(req.user.id) }, { $set: { ...parsed.data, updatedAt: new Date() } });
  res.json({ ok: true });
});

export default r;
