import { NextResponse } from "next/server";
import { createHmac, randomUUID } from "crypto";
import Razorpay from "razorpay";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  ApiAuthError,
  handleApiError,
  verifyStudentRequest,
} from "@/lib/server/auth";
import { toMillis } from "@/lib/server/match-helpers";
import { getEffectiveSubscription } from "@/lib/server/subscription";

function getRazorpayClient() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) return null;
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
}

export async function GET(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();

    const [subSummary, paymentsSnap] = await Promise.all([
      getEffectiveSubscription(auth.uid, auth.email),
      db
        .collection("payments")
        .where("uid", "==", auth.uid)
        .get(),
    ]);

    const receipts = paymentsSnap.docs
      .sort(
        (a, b) => toMillis(b.data()?.createdAt) - toMillis(a.data()?.createdAt)
      )
      .slice(0, 20)
      .map((doc) => {
      const d = doc.data();
      return {
        ...d,
        id: doc.id,
        createdAt: d.createdAt?.toDate?.()?.toISOString?.() || d.createdAt || "",
      };
    });

    const sandboxMode =
      process.env.RAZORPAY_SANDBOX_MODE !== "false" || !getRazorpayClient();

    return NextResponse.json({
      ...subSummary,
      receipts,
      sandboxMode,
      razorpayConfigured: Boolean(getRazorpayClient()),
      razorpayKeyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const body = (await req.json()) as {
      autopayAuthorized?: boolean;
      paymentMethod?: "upi_autopay" | "card";
    };

    if (!body.autopayAuthorized) {
      throw new ApiAuthError(
        "Explicit authorization is required before initiating recurring payments.",
        400,
        "AUTOPAY_CONSENT_REQUIRED"
      );
    }

    const subSummary = await getEffectiveSubscription(auth.uid, auth.email);
    const amountInr = subSummary.config.monthlyPriceInr;
    const amountPaise = Math.max(100, amountInr * 100);
    const receiptNumber = `VC-${Date.now().toString().slice(-8)}`;
    const db = getAdminDb();

    const rzp = getRazorpayClient();
    const sandboxMode = process.env.RAZORPAY_SANDBOX_MODE !== "false" || !rzp;

    if (!rzp) {
      // Explicit Sandbox Order when Razorpay credentials aren't added yet
      const sandboxOrderId = `order_sandbox_${randomUUID().slice(0, 12)}`;
      await db.collection("payments").doc(sandboxOrderId).set({
        id: sandboxOrderId,
        uid: auth.uid,
        amountInr,
        currency: "INR",
        provider: "razorpay",
        razorpayOrderId: sandboxOrderId,
        status: "created",
        method: body.paymentMethod || "upi_autopay",
        receiptNumber,
        sandbox: true,
        createdAt: FieldValue.serverTimestamp(),
      });

      return NextResponse.json({
        ok: true,
        sandboxMode: true,
        orderId: sandboxOrderId,
        amountPaise,
        amountInr,
        currency: "INR",
        receiptNumber,
        message:
          "Razorpay keys are not set yet — running in Sandbox Simulation Mode.",
      });
    }

    const order = await rzp.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: receiptNumber,
      notes: {
        uid: auth.uid,
        campusId: auth.campusId,
        method: body.paymentMethod || "upi_autopay",
      },
    });

    await db.collection("payments").doc(order.id).set({
      id: order.id,
      uid: auth.uid,
      amountInr,
      currency: "INR",
      provider: "razorpay",
      razorpayOrderId: order.id,
      status: "created",
      method: body.paymentMethod || "upi_autopay",
      receiptNumber,
      sandbox: sandboxMode,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({
      ok: true,
      sandboxMode,
      orderId: order.id,
      amountPaise,
      amountInr,
      currency: "INR",
      receiptNumber,
      keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const body = (await req.json()) as {
      orderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
      paymentMethod?: "upi_autopay" | "card";
      sandboxConfirm?: boolean;
    };

    const orderId = (body.orderId || "").trim();
    if (!orderId) {
      throw new ApiAuthError("Missing Razorpay orderId.", 400, "VALIDATION_ERROR");
    }

    const db = getAdminDb();
    const paymentRef = db.collection("payments").doc(orderId);
    const paymentSnap = await paymentRef.get();
    if (!paymentSnap.exists || paymentSnap.data()?.uid !== auth.uid) {
      throw new ApiAuthError("Payment order not found.", 404, "NOT_FOUND");
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (keySecret && !body.sandboxConfirm) {
      const expected = createHmac("sha256", keySecret)
        .update(`${orderId}|${body.razorpayPaymentId || ""}`)
        .digest("hex");
      if (expected !== body.razorpaySignature) {
        await paymentRef.update({ status: "failed" });
        throw new ApiAuthError(
          "Payment signature verification failed.",
          400,
          "INVALID_SIGNATURE"
        );
      }
    } else if (!orderId.startsWith("order_sandbox_")) {
      throw new ApiAuthError(
        "Razorpay secret is required to verify live payments.",
        400,
        "CONFIG_MISSING"
      );
    }

    const now = new Date();
    const nextMonth = new Date(now.getTime());
    nextMonth.setUTCMonth(nextMonth.getUTCMonth() + 1);
    const subSummary = await getEffectiveSubscription(auth.uid, auth.email);

    await db.runTransaction(async (tx) => {
      tx.update(paymentRef, {
        status: "captured",
        razorpayPaymentId:
          body.razorpayPaymentId || `pay_sandbox_${randomUUID().slice(0, 10)}`,
        method: body.paymentMethod || paymentSnap.data()?.method || "upi_autopay",
        capturedAt: FieldValue.serverTimestamp(),
      });

      tx.set(
        db.collection("subscriptions").doc(auth.uid),
        {
          uid: auth.uid,
          status: "active",
          monthlyPriceInr: subSummary.config.monthlyPriceInr,
          currentPeriodStart: now.toISOString(),
          currentPeriodEnd: nextMonth.toISOString(),
          nextBillingDate: nextMonth.toISOString(),
          autopayAuthorized: true,
          cancelAtPeriodEnd: false,
          boostsUsedThisPeriod: 0,
          superLikesUsedThisPeriod: 0,
          updatedAt: now.toISOString(),
        },
        { merge: true }
      );

      const notifRef = db.collection("notifications").doc();
      tx.set(notifRef, {
        id: notifRef.id,
        uid: auth.uid,
        type: "renewal",
        neutralTitle: "Campus Premium Activated",
        personalizedTitle: `Premium active until ${nextMonth
          .toISOString()
          .slice(0, 10)}`,
        body: `Receipt ${paymentSnap.data()?.receiptNumber} recorded (₹${
          subSummary.config.monthlyPriceInr
        }/month).`,
        link: "/settings?tab=subscription",
        read: false,
        createdAt: FieldValue.serverTimestamp(),
      });
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const auth = await verifyStudentRequest(req, {
      allowIncompleteOnboarding: true,
    });
    const db = getAdminDb();

    await db.collection("subscriptions").doc(auth.uid).set(
      {
        status: "cancelled",
        autopayAuthorized: false,
        cancelAtPeriodEnd: true,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
