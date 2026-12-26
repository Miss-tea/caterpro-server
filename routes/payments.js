import { Router } from "express";
import { randomUUID } from "node:crypto";
import SSLCommerzPayment from "sslcommerz-lts";
import { db, oid } from "../db.js";
import { verifyUser, allow } from "../middleware/auth.js";

const r = Router();
const payments = db.collection("payments");
const bookings = db.collection("bookings");
const gateway = () => new SSLCommerzPayment(process.env.SSL_STORE_ID, process.env.SSL_STORE_PASS, process.env.SSL_LIVE === "true");

r.post("/init/:bookingId", verifyUser, allow("customer"), async (req, res) => {
  const b = await bookings.findOne({ _id: oid(req.params.bookingId), customerId: req.user.id });
  if (!b || b.status !== "completed" || ["paid", "refunded"].includes(b.paymentStatus))
    return res.status(400).json({ message: "Payment is not available for this booking" });
  const tranId = `CP-${randomUUID().slice(0, 18)}`;
  await payments.insertOne({ tranId, bookingId: b._id, customerId: b.customerId, managerId: b.managerId,
    amount: b.totalAmount, status: "pending", createdAt: new Date() });
  const back = `${process.env.SERVER_URL}/api/payments`;
  const user = { name: req.user.name, email: req.user.email, phone: req.user.phone || "01700000000" };
  const out = await gateway().init({
    total_amount: b.totalAmount, currency: "BDT", tran_id: tranId,
    success_url: `${back}/success`, fail_url: `${back}/fail`, cancel_url: `${back}/fail`, ipn_url: `${back}/ipn`,
    shipping_method: "NO", product_name: b.packageSnapshot.name, product_category: "Catering", product_profile: "general",
    cus_name: user.name, cus_email: user.email, cus_phone: user.phone,
    cus_add1: b.location, cus_city: "Dhaka", cus_country: "Bangladesh",
  });
  if (!out?.GatewayPageURL) {
    console.error("SSLCommerz init failed:", out?.failedreason);
    return res.status(502).json({ message: `Payment gateway: ${out?.failedreason || "unavailable"}` });
  }
  res.json({ url: out.GatewayPageURL });
});

async function confirm({ val_id, tran_id }) {
  const p = await payments.findOne({ tranId: String(tran_id) });
  if (!p || !val_id) return false;
  if (p.status === "paid") return true;
  const v = await gateway().validate({ val_id });
  const ok = ["VALID", "VALIDATED"].includes(v.status) && v.tran_id === p.tranId &&
    Number(v.amount) === p.amount && (v.currency_type || v.currency) === "BDT";
  if (!ok) return false;
  const first = await bookings.updateOne(
    { _id: p.bookingId, status: "completed", paymentStatus: { $ne: "paid" } },
    { $set: { paymentStatus: "paid", paidAt: new Date(), tranId: p.tranId } });
  if (!first.modifiedCount) return false;
  await payments.updateOne({ _id: p._id }, { $set: { status: "paid", method: v.card_type, bankTranId: v.bank_tran_id } });
  await db.collection("notifications").insertOne({ userId: p.customerId, text: "Payment successful", read: false, createdAt: new Date() });
  return true;
}

r.post("/success", async (req, res) => {
  const ok = await confirm(req.body);
  res.redirect(303, `${process.env.CLIENT_URL}/dashboard/customer/bookings?payment=${ok ? "success" : "failed"}`);
});
r.post("/ipn", async (req, res) => { await confirm(req.body); res.sendStatus(200); });
r.post("/fail", async (req, res) => {
  await payments.updateOne({ tranId: String(req.body.tran_id), status: "pending" }, { $set: { status: "failed" } });
  res.redirect(303, `${process.env.CLIENT_URL}/dashboard/customer/bookings?payment=failed`);
});

r.get("/mine", verifyUser, allow("customer", "manager", "admin"), async (req, res) => {
  const query = req.user.role === "admin" ? {} : req.user.role === "manager"
    ? { managerId: req.user.id }
    : { customerId: req.user.id };
  res.json(await payments.find(query).sort({ createdAt: -1 }).toArray());
});

r.patch("/:id/refund", verifyUser, allow("admin"), async (req, res) => {
  const payment = await payments.findOne({ _id: oid(req.params.id), status: "paid" });
  if (!payment) return res.status(404).json({ message: "Paid payment not found" });
  const out = await gateway().initiateRefund({
    bank_tran_id: payment.bankTranId, refund_amount: payment.amount,
    refund_remarks: "CaterPro refund", refe_id: payment.tranId,
  });
  if (out?.status !== "success") return res.status(502).json({ message: "Refund failed" });
  await payments.updateOne({ _id: payment._id }, { $set: { status: "refunded", refundedAt: new Date() } });
  await bookings.updateOne({ _id: payment.bookingId }, { $set: { paymentStatus: "refunded" } });
  res.json({ ok: true });
});

export default r;
