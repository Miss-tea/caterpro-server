import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { db } from "../db.js";

const r = Router();
const schema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.email("Enter a valid email"),
  message: z.string().trim().min(10, "Write at least 10 characters").max(1000),
});

r.post("/", rateLimit({ windowMs: 60_000, limit: 3 }), async (req, res) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.issues[0].message });
  await db.collection("messages").insertOne({ ...parsed.data, createdAt: new Date() });
  res.status(201).json({ ok: true });
});

export default r;
