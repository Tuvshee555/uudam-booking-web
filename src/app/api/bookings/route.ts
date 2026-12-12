import { after } from "next/server";
import { BRAND } from "@/lib/brand";
import { Prisma, type BookingStatus } from "@prisma/client";

import { prisma } from "@/server/prisma";
import { requireAdmin } from "@/server/auth";
import {
  clientIp,
  handler,
  httpError,
  json,
  rateLimit,
  readJson,
  safeText,
} from "@/server/http";
import { generateReference } from "@/server/reference";
import { BookingError, createBooking, expireStaleHolds } from "@/server/booking";
import { noteHoldDue } from "@/server/siteState";
import { revalidateSeatChanges } from "@/server/revalidate";
import { qpayConfigured } from "@/server/qpay";
import { isBotSubmission } from "@/server/spam";
import { sendEmail } from "@/server/mail";
import { bookingCustomerEmail, bookingStaffEmail } from "@/server/emailTemplates";

/** Mongolian mobile numbers are 8 digits; allow a country code and separators. */
function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/[^\d+]/g, "");
  const bare = digits.replace(/^\+?976/, "");
  if (bare.length < 6 || bare.length > 15) return null;
  return digits.slice(0, 20);
}

function count(value: unknown, fallback = 0) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.min(parsed, 99);
}

const BOOKING_STATUSES = new Set<string>([
  "HELD",
  "PENDING_PAYMENT",
  "PARTIALLY_PAID",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
  "EXPIRED",
]);

/** GET /api/bookings — staff list. */
export const GET = handler(async (req: Request) => {
  await requireAdmin(req);

  // Cheap and keeps the list honest without a cron: anything whose hold ran
  // out is relabelled before staff see it, and a date it reopens shows as
  // bookable again on the storefront.
  const swept = await expireStaleHolds();
  revalidateSeatChanges(swept.seatChanges);

  const url = new URL(req.url);
  // One status, or several comma-separated ("HELD,PENDING_PAYMENT,PARTIALLY_PAID"
  // is the admin's "waiting for payment" view). Unknown names are ignored rather
  // than handed to Prisma, which would fail the whole request.
  const statuses = (url.searchParams.get("status") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter((value): value is BookingStatus => BOOKING_STATUSES.has(value));
  // Staff match a bank transfer by the reference the customer wrote on it, or
  // look someone up by the phone number they are calling from.
  const search = safeText(url.searchParams.get("search"), 80);
  const phoneDigits = search && /^[\d\s+()-]+$/.test(search) ? search.replace(/[^\d+]/g, "") : "";

  const bookings = await prisma.booking.findMany({
    where: {
      ...(statuses.length ? { status: { in: statuses } } : {}),
      ...(search
        ? {
            OR: [
              { reference: { contains: search, mode: "insensitive" as const } },
              ...(phoneDigits.length >= 3 ? [{ phone: { contains: phoneDigits } }] : []),
              { firstName: { contains: search, mode: "insensitive" as const } },
              { lastName: { contains: search, mode: "insensitive" as const } },
              { email: { contains: search, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    include: {
      trip: { select: { id: true, title: true, image: true, slug: true } },
      departure: { select: { id: true, startDate: true, endDate: true } },
      payments: { orderBy: { createdAt: "asc" } },
      travelers: true,
      handledBy: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });

  return json(bookings);
});

/**
 * POST /api/bookings — public. Creates a booking and holds the seats.
 *
 * Open by design, like the enquiry endpoint: requiring an account here would
 * cost the agency the sale. Rate limiting is the gate.
 */
export const POST = handler(async (req: Request) => {
  if (!BRAND.onlineBooking) throw httpError(403, "Онлайн захиалга хаалттай. Хүсэлт үлдээвэл ажилтан холбогдоно.");
  rateLimit(`booking:${clientIp(req)}`, { windowMs: 60 * 60 * 1000, max: 10 });

  const body = await readJson(req);

  // A hidden field no person sees or fills. A bot that fills it is told it
  // succeeded, so it has no reason to try again, and nothing is stored.
  if (isBotSubmission(body)) {
    return json({ reference: generateReference().replace("UUD-", "UUD-B-"), status: "HELD", totalPrice: 0, holdExpiresAt: null, duplicate: false, payment: { qpay: false, bankDetails: null } }, { status: 201 });
  }

  const firstName = safeText(body.firstName, 120);
  const phone = normalizePhone(body.phone);
  const tripId = safeText(body.tripId, 60);
  const departureId = safeText(body.departureId, 60);

  if (!firstName) throw httpError(400, "Нэрээ оруулна уу");
  if (!phone) throw httpError(400, "Утасны дугаараа зөв оруулна уу");
  if (!tripId || !departureId) throw httpError(400, "Аялал болон огноо сонгоно уу");

  const reference = generateReference().replace("UUD-", "UUD-B-");

  try {
    const booking = await createBooking({
      tripId,
      departureId,
      adults: count(body.adults, 1) || 1,
      children: count(body.children),
      infants: count(body.infants),
      firstName,
      lastName: safeText(body.lastName, 120),
      phone,
      email: safeText(body.email, 200)?.toLowerCase() ?? null,
      notes: safeText(body.notes, 2000),
      source: safeText(body.source, 120),
      visitorId: safeText(body.visitorId, 64),
      reference,
      paymentReference: reference,
    });

    // The transaction has committed: the trip's page shows the seats it left,
    // and the lists too when this booking filled the date.
    revalidateSeatChanges([booking.seatChange]);
    await noteHoldDue(booking.holdExpiresAt);

    const trip = await prisma.trip.findUnique({
      where: { id: tripId },
      select: { title: true },
    });

    const departure = await prisma.departure.findUnique({
      where: { id: departureId },
      select: { startDate: true },
    });

    // Notifications must never block the response — a customer should not see
    // a failure because SMTP was slow.
    const settings = await prisma.siteSettings.findUnique({
      where: { id: "default" },
      select: { bankDetails: true },
    });

    // The same booking sent twice: answer with the one already made, and do
    // not email anyone a second time.
    if (booking.duplicate) {
      return json({
        reference: booking.reference,
        status: booking.status,
        totalPrice: booking.totalPrice,
        holdExpiresAt: booking.holdExpiresAt,
        duplicate: true,
        payment: { qpay: qpayConfigured(), bankDetails: settings?.bankDetails ?? null },
      }, { status: 200 });
    }

    after(async () => {
      const payload = {
        reference: booking.reference,
        firstName,
        phone,
        email: safeText(body.email, 200),
        adults: booking.adults,
        children: booking.children,
        infants: booking.infants,
        totalPrice: booking.totalPrice,
        tripTitle: trip?.title ?? "Аялал",
        departureDate: departure?.startDate ?? null,
        bankDetails: settings?.bankDetails ?? null,
      };

      const office = process.env.ENQUIRY_NOTIFY_EMAIL || process.env.SMTP_USER;
      if (office) {
        await sendEmail({
          to: office,
          subject: `Шинэ захиалга ${booking.reference} — ${payload.tripTitle}`,
          html: bookingStaffEmail(payload),
        }).catch((err) => console.error("Staff booking email failed:", err));
      }

      const customerEmail = safeText(body.email, 200);
      if (customerEmail) {
        await sendEmail({
          to: customerEmail,
          subject: `Захиалга ${booking.reference} — ${BRAND.shortName}`,
          html: bookingCustomerEmail(payload),
        }).catch((err) => console.error("Customer booking email failed:", err));
      }
    });

    return json(
      {
        reference: booking.reference,
        status: booking.status,
        totalPrice: booking.totalPrice,
        holdExpiresAt: booking.holdExpiresAt,
        duplicate: false,
        // What the confirmation screen may offer: QPay only when it is set up,
        // bank details only when staff have entered them.
        payment: { qpay: qpayConfigured(), bankDetails: settings?.bankDetails ?? null },
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof BookingError) throw httpError(err.status, err.message);

    // P2028 ("Transaction API error") is what a booking transaction throws
    // under real contention on this exact departure/seat row — verified by
    // firing 5 concurrent requests at a 1-seat departure: exactly one booking
    // was created, no overselling, but the other four split between a clean
    // 409 and this raw error surfacing as an opaque 500. Same outcome
    // (someone else's request got there first), same customer-facing
    // message, just without the stack trace.
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      (err.code === "P2028" || err.code === "P2034")
    ) {
      throw httpError(409, "Энэ мөчид өөр хэрэглэгч захиалга хийж байна. Дахин оролдоно уу");
    }

    throw err;
  }
});
