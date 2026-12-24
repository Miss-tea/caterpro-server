import { Router } from "express";
import { z } from "zod";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
const col = db.collection("bookings");
const schema = z.object({
  packageId: z.string(),
  eventType: z.string().min(2),
  eventDate: z.coerce.date().refine((d) => d > new Date(), "Date must be in the future"),
  location: z.string().min(5),
  guests: z.number().int().positive().max(5000),
  notes: z.string().max(500).optional(),
});

r.post("/", verifyUser, allow("customer"), async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const data = parsed.data;
  const pack = await db.collection("packages").findOne({
    _id: oid(data.packageId), published: true, isDeleted: { $ne: true }, managerActive: { $ne: false }, adminHidden: { $ne: true },
  });
  if (!pack) return res.status(404).json({ message: "Package not available" });
  if (data.guests < pack.minGuests) return res.status(400).json({ message: `Minimum ${pack.minGuests} guests` });

  const result = await col.insertOne({
    ...data,
    customerId: req.user.id,
    customerName: req.user.name,
    managerId: pack.managerId,
    packageSnapshot: { name: pack.name, pricePerPerson: pack.pricePerPerson, image: pack.image, menu: pack.menu },
    totalAmount: pack.pricePerPerson * data.guests,
    status: "pending",
    paymentStatus: "unpaid",
    createdAt: new Date(),
  });
  await db.collection("notifications").insertOne({
    userId: req.user.id, text: `Quotation submitted: BDT ${pack.pricePerPerson * data.guests} for ${pack.name}`,
    read: false, createdAt: new Date(),
  });
  res.status(201).json({ id: result.insertedId });
});

const next = { pending: ["confirmed", "rejected"], confirmed: ["preparation"], preparation: ["in_progress"], in_progress: ["completed"] };

r.patch("/:id/status", verifyUser, allow("manager"), async (req, res) => {
  const booking = await col.findOne({ _id: oid(req.params.id), managerId: req.user.id });
  if (!booking) return res.status(404).json({ message: "Booking not found" });
  const { status } = req.body;
  if (!next[booking.status]?.includes(status)) return res.status(400).json({ message: "Invalid status change" });
  await col.updateOne({ _id: booking._id, status: booking.status }, { $set: { status } });
  await db.collection("notifications").insertOne({
    userId: booking.customerId, text: `Your booking is now ${status.replace("_", " ")}`, read: false, createdAt: new Date(),
  });
  res.json({ ok: true });
});

r.patch("/:id/cancel", verifyUser, allow("customer"), async (req, res) => {
  const out = await col.updateOne(
    { _id: oid(req.params.id), customerId: req.user.id, status: "pending" },
    { $set: { status: "cancelled" } });
  out.modifiedCount ? res.json({ ok: true }) : res.status(400).json({ message: "Only pending bookings can be cancelled" });
});

r.post("/:id/issue", verifyUser, allow("customer"), async (req, res) => {
  const parsed = z.object({ message: z.string().trim().min(10, "Write at least 10 characters").max(500) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  const b = await col.findOne({ _id: oid(req.params.id), customerId: req.user.id });
  if (!b) return res.status(404).json({ message: "Booking not found" });
  await db.collection("issues").insertOne({
    bookingId: String(b._id), customerName: req.user.name, message: parsed.data.message, status: "open", createdAt: new Date(),
  });
  res.status(201).json({ ok: true });
});

r.get("/mine", verifyUser, allow("customer", "manager"), async (req, res) => {
  const key = req.user.role === "manager" ? "managerId" : "customerId";
  res.json(await col.find({ [key]: req.user.id }).sort({ createdAt: -1 }).toArray());
});

r.get("/:id", verifyUser, async (req, res) => {
  const b = await col.findOne({ _id: oid(req.params.id) });
  const ok = b && (req.user.role === "admin" || b.customerId === req.user.id || b.managerId === req.user.id);
  ok ? res.json(b) : res.status(404).json({ message: "Booking not found" });
});

export default r;
