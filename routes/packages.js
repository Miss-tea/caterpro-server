import { Router } from "express";
import { db, oid } from "../db.js";

const r = Router();
const col = db.collection("packages");
const visible = { published: true, isDeleted: { $ne: true }, managerActive: { $ne: false }, adminHidden: { $ne: true } };

r.get("/", async (req, res) => {
  const { search, category, min, max, sort } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 9));
  const q = { ...visible };
  if (search) q.name = { $regex: String(search).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  if (category) q.category = String(category);
  if (min || max) q.pricePerPerson = { ...(min && { $gte: Number(min) }), ...(max && { $lte: Number(max) }) };
  const order = sort === "price_asc" ? { pricePerPerson: 1 } : sort === "price_desc" ? { pricePerPerson: -1 } : { _id: -1 };
  const [items, total] = await Promise.all([
    col.find(q).sort(order).skip((page - 1) * limit).limit(limit).toArray(),
    col.countDocuments(q),
  ]);
  res.json({ items, total, pages: Math.ceil(total / limit) });
});

r.get("/:id", async (req, res) => {
  const pack = await col.findOne({ _id: oid(req.params.id), ...visible });
  if (!pack) return res.status(404).json({ message: "Package not found" });
  const m = await db.collection("user").findOne({ _id: oid(pack.managerId) });
  // Send only public business details, never the whole user record.
  const business = m && {
    name: m.businessName || m.name, description: m.businessDescription, address: m.businessAddress,
    image: m.businessImage, phone: m.phone,
  };
  res.json({ ...pack, business });
});

export default r;
