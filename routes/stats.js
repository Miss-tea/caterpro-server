import { Router } from "express";
import { db } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
r.use(verifyUser);

r.get("/customer", allow("customer"), async (req, res) => {
  const [stats] = await db.collection("bookings").aggregate([
    { $match: { customerId: req.user.id } },
    { $facet: {
      total: [{ $count: "n" }],
      byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
      upcoming: [{ $match: { eventDate: { $gte: new Date() }, status: { $nin: ["cancelled", "rejected", "completed"] } } }],
      paid: [{ $match: { paymentStatus: "paid" } }, { $group: { _id: null, sum: { $sum: "$totalAmount" } } }],
    } },
  ]).toArray();
  res.json(stats || {});
});

async function bookingStats(req, match) {
  const [stats] = await db.collection("bookings").aggregate([
    { $match: match },
    { $facet: {
      total: [{ $count: "n" }],
      byStatus: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
      monthly: [
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, revenue: { $sum: "$totalAmount" } } },
        { $sort: { _id: 1 } },
      ],
      popular: [{ $group: { _id: "$packageSnapshot.name", count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }],
      paidCount: [{ $match: { paymentStatus: "paid" } }, { $count: "n" }],
      awaiting: [{ $match: { status: "completed", paymentStatus: { $ne: "paid" } } }],
    } },
  ]).toArray();
  return stats || {};
}

r.get("/manager", allow("manager"), async (req, res) => {
  const packages = await db.collection("packages").countDocuments({ managerId: req.user.id, isDeleted: { $ne: true } });
  res.json({ ...(await bookingStats(req, { managerId: req.user.id })), packages });
});

r.get("/admin", allow("admin"), async (req, res) => {
  const users = db.collection("user");
  const [stats, customers, managers, packages] = await Promise.all([
    bookingStats(req, {}),
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "manager" }),
    db.collection("packages").countDocuments({ isDeleted: { $ne: true } }),
  ]);
  res.json({ ...stats, customers, managers, packages });
});

export default r;
