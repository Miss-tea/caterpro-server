import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { GoogleGenAI } from "@google/genai";
import { db } from "../db.js";

const r = Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

r.post("/chat", rateLimit({ windowMs: 60_000, limit: 10 }), async (req, res) => {
  const history = (Array.isArray(req.body.messages) ? req.body.messages : []).slice(-8)
    .map((m) => ({ role: m.role === "model" ? "model" : "user", parts: [{ text: String(m.text).slice(0, 800) }] }));
  if (!history.length) return res.status(400).json({ message: "Type a question" });
  const packs = await db.collection("packages")
    .find({ published: true, isDeleted: { $ne: true }, managerActive: { $ne: false } },
      { projection: { name: 1, category: 1, pricePerPerson: 1, minGuests: 1, description: 1, "menu.name": 1 } })
    .limit(60).toArray();
  const system = `You are CaterPro Assistant. Recommend only packages in PACKAGES. Never invent prices or availability.
Total = pricePerPerson x guests. Respect minGuests and budget. If nothing fits, say so.
Booking: customer requests, manager accepts, no advance payment; full payment after the event is completed.
PACKAGES: ${JSON.stringify(packs)}`;

  for (const model of [process.env.GEMINI_MODEL, "gemini-3.6-flash"]) {
    try {
      const out = await ai.models.generateContent({ model, contents: history, config: { systemInstruction: system } });
      return res.json({ reply: out.text });
    } catch (e) {
      console.error(model, e.message);
    }
  }
  res.status(503).json({ message: "Assistant is busy, please try again" });
});

export default r;
