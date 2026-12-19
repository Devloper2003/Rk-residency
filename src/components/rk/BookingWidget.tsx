"use client";

import { useEffect, useState, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
    X, Calendar, Users, Check, Loader2, ChevronRight, ChevronLeft, FileText,
  ShieldCheck, Sparkles, Mail, Phone, User, MessageSquare, Tag, XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { safeJsonArray } from "@/lib/utils";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Calendar as CalendarPicker } from "@/components/ui/calendar";
import { Diya, Lotus } from "./Motifs";
import type { Room } from "./Rooms";
import { PARTIAL_PERCENT, payableNow, dueAtHotel } from "@/lib/payment-modes";
import { toast } from "sonner";

type PlanInfo = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  inclusions: string[];
  pricePerNight: number; // standard 2-person rate
  priceSingle: number; // 1-person rate (falls back to double when unset)
  extraAdultPrice: number;
  extraChildPrice: number;
  sortOrder: number;
};
type RoomWithPlans = Room & { plans?: PlanInfo[] };
type NightRate = { date: string; price: number; override: boolean };

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  preselectRoom?: Room | null;
  preselectPlanId?: string | null;
};

const STEPS = ["Dates & Room", "Guests", "Payment", "Confirmation"] as const;
type Step = (typeof STEPS)[number];

const GST_RATE = 0.05; // 5% GST — the only extra, exactly as published everywhere

/**
 * Format a Date as the guest's own calendar day (YYYY-MM-DD, local parts).
 * Historically this widget sent local-midnight ISO timestamps, which the UTC
 * server turned into the PREVIOUS day (an IST guest picking 10 Nov became
 * 2026-11-09). Sending plain date strings keeps guest-selected days, admin
 * inventory keys and printed documents perfectly aligned.
 */
function istDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function BookingWidget({ open, onOpenChange, preselectRoom, preselectPlanId }: Props) {
  const [rooms, setRooms] = useState<RoomWithPlans[]>([]);
  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [dateRange, setDateRange] = useState<{ from?: Date; to?: Date }>({});
  const [selectedRoomId, setSelectedRoomId] = useState<string>("");
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [dayRates, setDayRates] = useState<{ nights: NightRate[]; subtotal: number; closedDates: string[] } | null>(null);
  const [guests, setGuests] = useState({ adults: 2, children: 0 });
  const [contact, setContact] = useState({ name: "", email: "", phone: "", requests: "" });
  const [paymentMethod, setPaymentMethod] = useState<"PREPAID" | "PARTIAL_PAID" | "PAY_AT_HOTEL">("PREPAID");
    const [submitting, setSubmitting] = useState(false);
  const [discountCode, setDiscountCode] = useState("");
  const [discountInfo, setDiscountInfo] = useState<{ code: string; pct: number } | null>(null);
  const [discountLoading, setDiscountLoading] = useState(false);
  const [discountError, setDiscountError] = useState("");
  const [confirmedRef, setConfirmedRef] = useState<string | null>(null);
  const [confirmedBookingId, setConfirmedBookingId] = useState<string | null>(null);
  const [confirmedToken, setConfirmedToken] = useState<string>("");

  // Load rooms
  useEffect(() => {
    if (!open) return;
    fetch("/api/rooms")
      .then((r) => r.json())
      .then((data) => setRooms(data.rooms || []))
      .catch(() => {});
  }, [open]);

  // Preselect room when opening with one
  useEffect(() => {
    if (preselectRoom) {
      setSelectedRoomId(preselectRoom.id);
    }
  }, [preselectRoom]);

  // Preselect rate plan when opening with one (from a room detail plan card)
  useEffect(() => {
    if (preselectPlanId) setSelectedPlanId(preselectPlanId);
  }, [preselectPlanId, open]);

  // Reset on close
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => {
        setStep(0);
        setDateRange({});
        setSelectedRoomId("");
        setSelectedPlanId("");
        setDayRates(null);
        setGuests({ adults: 2, children: 0 });
        setContact({ name: "", email: "", phone: "", requests: "" });
        setDiscountCode("");
        setDiscountInfo(null);
        setDiscountError("");
        setConfirmedRef(null);
      }, 300);
      return () => clearTimeout(t);
    }
  }, [open]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId),
    [rooms, selectedRoomId]
  );

  const selectedPlan = useMemo(
    () => selectedRoom?.plans?.find((p) => p.id === selectedPlanId) || null,
    [selectedRoom, selectedPlanId]
  );

  // Auto-select the owner's first plan when a room with plans is chosen;
  // keep an explicitly preselected plan if it belongs to this room.
  useEffect(() => {
    const plans = selectedRoom?.plans || [];
    if (plans.length === 0) {
      if (selectedPlanId) setSelectedPlanId("");
      return;
    }
    if (!selectedPlanId || !plans.some((p) => p.id === selectedPlanId)) {
      setSelectedPlanId(plans[0].id);
    }
  }, [selectedRoom, selectedPlanId]);

  // Fetch the day-wise effective rates for the chosen plan + dates + OCCUPANCY
  // (festival surge / weekend pricing and 1-person vs 2-person rates set by
  // the admin in the rate calendar).
  useEffect(() => {
    if (!open || !selectedRoomId || !selectedPlanId || !dateRange.from || !dateRange.to) {
      setDayRates(null);
      return;
    }
    let cancelled = false;
    const ci = istDateString(dateRange.from);
    const co = istDateString(dateRange.to);
    fetch(`/api/rooms/rates?roomId=${selectedRoomId}&planId=${selectedPlanId}&checkIn=${ci}&checkOut=${co}&adults=${guests.adults}&children=${guests.children}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d && d.ok) setDayRates({ nights: d.nights, subtotal: d.subtotal, closedDates: d.closedDates || [] }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [open, selectedRoomId, selectedPlanId, dateRange.from, dateRange.to, guests.adults, guests.children]);

  const nights = useMemo(() => {
    if (!dateRange.from || !dateRange.to) return 0;
    return Math.max(
      0,
      Math.round((dateRange.to.getTime() - dateRange.from.getTime()) / (1000 * 60 * 60 * 24))
    );
  }, [dateRange]);

    // Validate discount code
  const validateDiscount = async (code: string) => {
    if (!code.trim()) { setDiscountInfo(null); setDiscountError(""); return; }
    if (!contact.email || !/^\S+@\S+\.\S+$/.test(contact.email)) {
      setDiscountError("Enter your email first to apply a coupon");
      setDiscountInfo(null);
      return;
    }
    setDiscountLoading(true);
    setDiscountError("");
    try {
      const res = await fetch("/api/discount/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, email: contact.email }),
      });
      const data = await res.json();
      if (data.ok) {
        setDiscountInfo({ code: data.code, pct: data.discountPct });
        setDiscountError("");
        toast.success(`${data.discountPct}% discount applied!`);
      } else {
        setDiscountInfo(null);
        setDiscountError(data.error || "Invalid coupon code");
      }
    } catch {
      setDiscountError("Failed to validate coupon");
    }
    setDiscountLoading(false);
  };

  const clearDiscount = () => {
    setDiscountCode("");
    setDiscountInfo(null);
    setDiscountError("");
  };

  const pricing = useMemo(() => {
    if (!selectedRoom || nights === 0) return null;
    // Occupancy-adjusted nightly base: 1 adult → single rate, 2+ → double,
    // plus per-night extras for adults beyond 2 and for children.
    const extrasPerNight = selectedPlan
      ? Math.max(0, guests.adults - 2) * (selectedPlan.extraAdultPrice || 0) + guests.children * (selectedPlan.extraChildPrice || 0)
      : 0;
    const planRoomRate = selectedPlan
      ? guests.adults <= 1
        ? Math.min(selectedPlan.priceSingle || selectedPlan.pricePerNight, selectedPlan.pricePerNight)
        : selectedPlan.pricePerNight
      : selectedRoom.basePrice;
    const perNight = planRoomRate + extrasPerNight;
    const extrasTotal = extrasPerNight * nights;
    const subtotal = dayRates ? dayRates.subtotal : perNight * nights;
    const discountAmt = discountInfo ? Math.round(subtotal * (discountInfo.pct / 100)) : 0;
    const subtotalAfterDiscount = subtotal - discountAmt;
    const taxes = Math.round(subtotalAfterDiscount * GST_RATE);
    const total = subtotalAfterDiscount + taxes;
    const hasDayRates = !!dayRates && dayRates.nights.some((n) => n.override);
    const closedDates = dayRates?.closedDates || [];
    return {
      subtotal, discountAmt, subtotalAfterDiscount, taxes, total,
      perNight, hasDayRates, extrasTotal, closedDates, planClosed: closedDates.length > 0,
      planName: selectedPlan?.name || null,
      planCode: selectedPlan?.code || null,
      discountPct: discountInfo?.pct || 0,
    };
  }, [selectedRoom, selectedPlan, dayRates, nights, discountInfo, guests.adults, guests.children]);

  const canProceedDates = !!dateRange.from && !!dateRange.to && !!selectedRoomId && nights > 0 && !pricing?.planClosed;
  const canProceedGuests =
    contact.name.length > 1 &&
    /^\S+@\S+\.\S+$/.test(contact.email) &&
    contact.phone.length >= 8;

  // Set the moment Razorpay reports success — guards the dismiss handler from
  // cancelling a booking whose payment actually went through.
  const paidRef = useRef(false);

  const handleConfirm = async () => {
    if (!selectedRoom || !dateRange.from || !dateRange.to) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          roomId: selectedRoom.id,
          planId: selectedPlanId || undefined,
          checkIn: istDateString(dateRange.from),
          checkOut: istDateString(dateRange.to),
          nights,
          adults: guests.adults,
          children: guests.children,
          guestName: contact.name,
          guestEmail: contact.email,
          guestPhone: contact.phone,
          specialRequests: contact.requests,
          paymentMethod,
          discountCode: discountInfo?.code || undefined,
        }),          // ← ye JSON.stringify ko close karta hai
      });            // ← ye fetch() ko close karta hai

    
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Booking failed");

       // ── STEP B: If PREPAID or PARTIAL_PAID → open Razorpay checkout ──
      if (paymentMethod === "PREPAID" || paymentMethod === "PARTIAL_PAID") {
        // 1. Create Razorpay order on server
        const orderRes = await fetch("/api/razorpay/order", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ bookingId: data.bookingId }),
        });
        const orderData = await orderRes.json();
        if (!orderRes.ok) throw new Error(orderData.error || "Failed to create payment order");

        // 2. Open Razorpay checkout modal
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rzp = new (window as any).Razorpay({
          key: orderData.keyId,
          amount: orderData.amount,
          currency: orderData.currency,
          order_id: orderData.orderId,
          name: "RK Residency",
          description: `${orderData.roomName} · ${orderData.referenceCode}`,
          image: "/logo.svg",
          prefill: {
            name: orderData.guestName,
            email: orderData.guestEmail,
            contact: orderData.guestPhone,
          },
          theme: {
            color: "#0E4C4F", // teal brand color
          },
          modal: {
            ondismiss: () => {
              if (paidRef.current) {
                // Payment already succeeded — nothing to cancel.
                setSubmitting(false);
                return;
              }
              // Owner preference: cancel IMMEDIATELY when the guest closes the
              // payment window without paying — inventory frees up right away.
              fetch("/api/bookings/abandon", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ bookingId: data.bookingId, token: data.downloadToken || "" }),
              })
                .then((r) => r.json())
                .then((j: { cancelled?: boolean }) => {
                  if (j?.cancelled) {
                    toast.error("Booking cancelled", {
                      description:
                        "Payment wasn't completed, so this booking was cancelled and the room released. Please start a new booking to try again.",
                    });
                  }
                })
                .catch(() => {});
              setSubmitting(false);
            },
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          handler: async (response: any) => {
            paidRef.current = true;
            // 3. Verify payment signature on server
            try {
              const verifyRes = await fetch("/api/razorpay/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_signature: response.razorpay_signature,
                  bookingId: data.bookingId,
                }),
              });
              const verifyData = await verifyRes.json();

              if (!verifyRes.ok) {
                throw new Error(verifyData.error || "Payment verification failed");
              }

              // 4. Success → show confirmation
              setConfirmedRef(data.referenceCode);
              setConfirmedBookingId(data.bookingId);
              setConfirmedToken(data.downloadToken || "");
              setStep(3);
              toast.success(paymentMethod === "PARTIAL_PAID" ? "Advance payment successful!" : "Payment successful!", {
                description: paymentMethod === "PARTIAL_PAID"
                  ? `Reference ${data.referenceCode} · 20% advance paid, balance at hotel`
                  : `Reference ${data.referenceCode} · Paid online`,
              });
            } catch (verifyErr: unknown) {
              const msg = verifyErr instanceof Error ? verifyErr.message : "Verification failed";
              toast.error("Payment verification failed", { description: msg });
              // Still show confirmation since payment was captured
              // The webhook will handle the status update
              setConfirmedRef(data.referenceCode);
              setConfirmedBookingId(data.bookingId);
              setConfirmedToken(data.downloadToken || "");
              setStep(3);
            }
          },
        });

        rzp.open();
        // Don't set submitting=false here — handler will do it
        return;
      }

      // ── STEP C: PAY_AT_HOTEL → direct confirm (no gateway) ──
      setConfirmedRef(data.referenceCode);
      setConfirmedBookingId(data.bookingId);
      setConfirmedToken(data.downloadToken || "");
      setStep(3);
      toast.success("Booking confirmed!", {
        description: `Reference ${data.referenceCode} · Pay at hotel on arrival`,
      });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Please try again";
      toast.error("Booking failed", { description: msg });
    } finally {
    // Only reset submitting if we're not waiting for Razorpay modal
      if (paymentMethod !== "PREPAID" && paymentMethod !== "PARTIAL_PAID") {
        setSubmitting(false);
      }
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Booking widget"
        >
          <div
            className="absolute inset-0 bg-charcoal/70 backdrop-blur-sm"
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            initial={{ y: "100%", opacity: 0.6 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0.6 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl bg-ivory shadow-2xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-charcoal/10 bg-teal px-5 py-4 text-ivory sm:px-6">
              <div className="flex items-center gap-3">
                <Lotus size={20} className="text-gold-soft" />
                <div>
                  <h3 className="font-serif text-lg font-semibold">
                    Reserve your stay
                  </h3>
                  <p className="font-display text-xs uppercase tracking-wider text-ivory/70">
                    Direct booking · Best price · Free cancellation
                  </p>
                </div>
              </div>
              <button
                onClick={() => onOpenChange(false)}
                className="grid h-9 w-9 place-items-center rounded-full border border-ivory/25 text-ivory transition-colors hover:bg-ivory/10 focus-ring"
                aria-label="Close booking widget"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Stepper */}
            <div className="flex items-center justify-between gap-2 border-b border-charcoal/10 bg-ivory px-5 py-3 sm:px-6">
              {STEPS.map((label, i) => (
                <div key={label} className="flex flex-1 items-center gap-2">
                  <div
                    className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-bold transition-all ${
                      i < step
                        ? "border-teal bg-teal text-ivory"
                        : i === step
                        ? "border-gold bg-gold text-charcoal"
                        : "border-charcoal/20 bg-white text-charcoal/40"
                    }`}
                  >
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </div>
                  <span
                    className={`hidden font-display text-xs uppercase tracking-wider sm:block ${
                      i <= step ? "text-charcoal" : "text-charcoal/40"
                    }`}
                  >
                    {label}
                  </span>
                  {i < STEPS.length - 1 && (
                    <div
                      className={`h-px flex-1 ${i < step ? "bg-teal" : "bg-charcoal/15"}`}
                    />
                  )}
                </div>
              ))}
            </div>

            {/* Body */}
            <div className="scrollbar-thin flex-1 overflow-y-auto bg-ivory-deep/30 px-5 py-5 sm:px-6">
              {/* STEP 0 — dates + room */}
              {step === 0 && (
                <div className="space-y-5">
                  <div className="grid gap-5 md:grid-cols-2">
                    {/* Calendar */}
                    <div>
                      <Label className="mb-2 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <Calendar className="h-3.5 w-3.5" /> Select check-in &amp; check-out
                      </Label>
                      <div className="rounded-2xl border border-charcoal/10 bg-white p-3">
                        <CalendarPicker
                          mode="range"
                          numberOfMonths={1}
                          disabled={(d) => d < new Date(new Date().setHours(0, 0, 0, 0))}
                          selected={{
                            from: dateRange.from,
                            to: dateRange.to,
                          }}
                          onSelect={(range) =>
                            setDateRange({ from: range?.from, to: range?.to })
                          }
                          className="rk-calendar"
                        />
                      </div>
                    </div>

                    {/* Room selection */}
                    <div>
                      <Label className="mb-2 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <Sparkles className="h-3.5 w-3.5" /> Choose your room
                      </Label>
                      <div className="scrollbar-thin max-h-[336px] space-y-2 overflow-y-auto pr-1">
                        {rooms.length === 0 ? (
                          <div className="flex h-32 items-center justify-center">
                            <Loader2 className="h-5 w-5 animate-spin text-teal" />
                          </div>
                        ) : (
                          rooms.map((r) => {
                            const sel = r.id === selectedRoomId;
                            return (
                              <button
                                key={r.id}
                                onClick={() => setSelectedRoomId(r.id)}
                                className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition-all focus-ring ${
                                  sel
                                    ? "border-gold bg-gold/10 shadow-sm"
                                    : "border-charcoal/10 bg-white hover:border-teal/30"
                                }`}
                                aria-pressed={sel}
                              >
                                <div
                                  className="h-14 w-14 shrink-0 rounded-lg bg-cover bg-center"
                                  style={{
                                    backgroundImage: `url(${safeJsonArray<string>(r.imageUrls)[0] || "/images/heritage-room.webp"})`,
                                  }}
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="font-serif text-sm font-semibold text-charcoal">
                                    {r.name}
                                  </div>
                                  <div className="font-display text-xs text-charcoal-soft">
                                    {r.maxGuests} guests · {r.sizeSqft} sq.ft · {r.bedType}
                                  </div>
                                  <div className="mt-0.5 font-serif text-sm font-bold text-teal">
                                    ₹{r.basePrice.toLocaleString("en-IN")}
                                    <span className="font-sans text-[10px] font-normal text-charcoal-soft">
                                      {" "}/ night
                                    </span>
                                  </div>
                                </div>
                                <div
                                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${
                                    sel ? "border-gold bg-gold" : "border-charcoal/20"
                                  }`}
                                >
                                  {sel && <Check className="h-3 w-3 text-charcoal" />}
                                </div>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Rate plan selection — OTA-style EP / CP / MAP / AP */}
                  {selectedRoom?.plans && selectedRoom.plans.length > 0 && (
                    <div>
                      <Label className="mb-2 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <Sparkles className="h-3.5 w-3.5" /> Rate plan — choose what's included
                      </Label>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {selectedRoom.plans.map((p) => {
                          const sel = p.id === selectedPlanId;
                          const single = p.priceSingle || p.pricePerNight;
                          const soloDeal = single < p.pricePerNight;
                          return (
                            <button
                              key={p.id}
                              onClick={() => setSelectedPlanId(p.id)}
                              className={`rounded-xl border p-3 text-left transition-all focus-ring ${
                                sel
                                  ? "border-gold bg-gold/10 shadow-sm"
                                  : "border-charcoal/10 bg-white hover:border-teal/30"
                              }`}
                              aria-pressed={sel}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-teal px-1.5 py-0.5 font-display text-[10px] font-bold tracking-wider text-ivory">
                                  {p.code}
                                </span>
                                <span className="font-serif text-sm font-bold text-teal">
                                  ₹{p.pricePerNight.toLocaleString("en-IN")}
                                  <span className="font-sans text-[10px] font-normal text-charcoal-soft"> / night</span>
                                </span>
                              </div>
                              <div className="mt-1.5 font-display text-xs font-semibold text-charcoal">{p.name}</div>
                              {/* Occupancy rates — 1 person can be cheaper than 2 */}
                              <div className="mt-1 flex flex-wrap gap-x-3 font-display text-[10px] text-charcoal-soft">
                                <span>2 guests ₹{p.pricePerNight.toLocaleString("en-IN")}</span>
                                {soloDeal && <span className="font-semibold text-teal">1 guest ₹{single.toLocaleString("en-IN")}</span>}
                                {p.extraAdultPrice > 0 && <span>+1 adult ₹{p.extraAdultPrice.toLocaleString("en-IN")}</span>}
                                {p.extraChildPrice > 0 && <span>+1 child ₹{p.extraChildPrice.toLocaleString("en-IN")}</span>}
                              </div>
                              {p.inclusions.length > 0 && (
                                <div className="mt-0.5 font-display text-[10px] leading-relaxed text-charcoal-soft">
                                  {p.inclusions.join(" · ")}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Live price preview */}
                  {pricing && (
                    <div className="rounded-2xl border border-gold/30 bg-white p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-serif text-sm font-semibold text-charcoal">
                          Live price estimate
                        </span>
                        <span className="rounded-full bg-teal/8 px-2 py-0.5 font-display text-[10px] uppercase tracking-wider text-teal">
                          {nights} {nights === 1 ? "night" : "nights"}
                        </span>
                      </div>
                      <div className="space-y-1.5 font-display text-sm text-charcoal-soft">
                        {pricing.planName && (
                          <div className="mb-1 flex items-center gap-1.5">
                            <span className="rounded bg-teal px-1.5 py-0.5 font-display text-[9px] font-bold tracking-wider text-ivory">{pricing.planCode}</span>
                            <span className="font-display text-xs text-charcoal">{pricing.planName}</span>
                            <span className="font-display text-[10px] text-charcoal-soft">
                              · {guests.adults} {guests.adults === 1 ? "adult" : "adults"}{guests.children > 0 ? ` · ${guests.children} ${guests.children === 1 ? "child" : "children"}` : ""}
                            </span>
                          </div>
                        )}
                        {pricing.planClosed ? (
                          <div className="rounded-xl border border-marsala/30 bg-marsala/5 p-3 font-display text-xs text-marsala">
                            This plan is closed by the hotel for {pricing.closedDates.length === 1 ? "one of your nights" : `${pricing.closedDates.length} of your nights`}
                            {pricing.closedDates.length > 0 && ` (${pricing.closedDates.map((d) => new Date(d + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })).join(", ")})`}. Please pick another plan or change your dates.
                          </div>
                        ) : (
                          <Row
                            label={pricing.hasDayRates ? "Nightly rates (day-wise)" : `₹${pricing.perNight.toLocaleString("en-IN")} × ${nights}`}
                            value={`₹${pricing.subtotal.toLocaleString("en-IN")}`}
                          />
                        )}
                        {!pricing.planClosed && pricing.extrasTotal > 0 && (
                          <Row
                            label={`Extra guests (${Math.max(0, guests.adults - 2) > 0 ? `${guests.adults - 2} adult${guests.adults - 2 > 1 ? "s" : ""}` : ""}${Math.max(0, guests.adults - 2) > 0 && guests.children > 0 ? " + " : ""}${guests.children > 0 ? `${guests.children} child${guests.children > 1 ? "ren" : ""}` : ""})`}
                            value={`₹${pricing.extrasTotal.toLocaleString("en-IN")}`}
                          />
                        )}
                        {!pricing.planClosed && pricing.discountAmt > 0 && (
                          <Row label={`Discount (${pricing.discountPct}%)`} value={`-₹${pricing.discountAmt.toLocaleString("en-IN")}`} />
                        )}
                        {!pricing.planClosed && <Row label="GST (5%)" value={`₹${pricing.taxes.toLocaleString("en-IN")}`} />}
                        {!pricing.planClosed && pricing.hasDayRates && (
                          <div className="font-display text-[10px] text-charcoal-soft/70">
                            Includes festival / weekend day-wise rates set by the hotel.
                          </div>
                        )}
                        {!pricing.planClosed && (
                          <div className="mt-2 flex items-center justify-between border-t border-charcoal/10 pt-2">
                            <span className="font-serif text-base font-semibold text-charcoal">Total</span>
                            <span className="font-serif text-xl font-bold text-teal">
                              ₹{pricing.total.toLocaleString("en-IN")}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 1 — guests + contact */}
              {step === 1 && (
                <div className="space-y-5">
                  <div>
                    <Label className="mb-2 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                      <Users className="h-3.5 w-3.5" /> Number of guests
                    </Label>
                    <div className="grid grid-cols-2 gap-3">
                      <GuestCounter label="Adults" value={guests.adults} min={1} max={selectedRoom?.maxGuests || 6} onChange={(v) => setGuests((g) => ({ ...g, adults: v }))} />
                      <GuestCounter label="Children" value={guests.children} min={0} max={4} onChange={(v) => setGuests((g) => ({ ...g, children: v }))} />
                    </div>
                    {selectedRoom && (
                      <p className="mt-2 font-display text-xs text-charcoal-soft">
                        Max {selectedRoom.maxGuests} guests for {selectedRoom.name}.
                      </p>
                    )}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="bk-name" className="mb-1.5 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <User className="h-3.5 w-3.5" /> Full name
                      </Label>
                      <Input id="bk-name" value={contact.name} onChange={(e) => setContact((c) => ({ ...c, name: e.target.value }))} placeholder="Anjali Mehta" className="bg-white" />
                    </div>
                    <div>
                      <Label htmlFor="bk-email" className="mb-1.5 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <Mail className="h-3.5 w-3.5" /> Email
                      </Label>
                      <Input id="bk-email" type="email" value={contact.email} onChange={(e) => setContact((c) => ({ ...c, email: e.target.value }))} placeholder="anjali@example.com" className="bg-white" />
                    </div>
                    <div>
                      <Label htmlFor="bk-phone" className="mb-1.5 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <Phone className="h-3.5 w-3.5" /> Phone (with country code)
                      </Label>
                      <Input id="bk-phone" value={contact.phone} onChange={(e) => setContact((c) => ({ ...c, phone: e.target.value }))} placeholder="+91 XXXXX XXXXX" className="bg-white" />
                    </div>
                    <div>
                      <Label htmlFor="bk-requests" className="mb-1.5 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                        <MessageSquare className="h-3.5 w-3.5" /> Special requests (optional)
                      </Label>
                      <Input id="bk-requests" value={contact.requests} onChange={(e) => setContact((c) => ({ ...c, requests: e.target.value }))} placeholder="Early check-in, airport pickup…" className="bg-white" />
                    </div>
                  </div>
                  <div className="rounded-xl border border-gold/30 bg-gold/5 p-3">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal" />
                      <p className="font-display text-xs leading-relaxed text-charcoal-soft">
                        Your details are encrypted in transit. We use them only to
                        confirm your booking and send a calendar invite — never for
                        third-party marketing.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2 — payment */}
              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <Label className="mb-2 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                      <ShieldCheck className="h-3.5 w-3.5" /> Payment mode
                    </Label>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {[
                        { id: "PREPAID" as const, label: "Prepaid", sub: "Pay 100% online now · UPI, cards, netbanking", flag: "⚡" },
                        { id: "PARTIAL_PAID" as const, label: "Partial Paid", sub: `Pay ${PARTIAL_PERCENT}% online now · balance at hotel`, flag: "💰" },
                        { id: "PAY_AT_HOTEL" as const, label: "Pay at Hotel", sub: "Reserve now · pay 100% on arrival by UPI, cash or card — no card needed to book", flag: "🏨" },
                      ].map((p) => (
                        <button
                          key={p.id}
                          onClick={() => setPaymentMethod(p.id)}
                          className={`rounded-xl border p-3 text-left transition-all focus-ring ${
                            paymentMethod === p.id
                              ? "border-gold bg-gold/10"
                              : "border-charcoal/10 bg-white hover:border-teal/30"
                          }`}
                          aria-pressed={paymentMethod === p.id}
                        >
                          <div className="text-2xl">{p.flag}</div>
                          <div className="mt-1 font-serif text-sm font-semibold text-charcoal">{p.label}</div>
                          <div className="font-display text-[10px] leading-snug text-charcoal-soft">{p.sub}</div>
                        </button>
                      ))}
                    </div>
                    {pricing && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-teal/5 px-3 py-2 font-display text-xs">
                        {paymentMethod === "PARTIAL_PAID" ? (
                          <>
                            <span className="text-charcoal-soft">Pay now: <strong className="text-teal">₹{payableNow(paymentMethod, pricing.total).toLocaleString("en-IN")}</strong> ({PARTIAL_PERCENT}%)</span>
                            <span className="text-charcoal-soft">Due at hotel: <strong className="text-marsala">₹{dueAtHotel(paymentMethod, pricing.total).toLocaleString("en-IN")}</strong></span>
                          </>
                        ) : paymentMethod === "PAY_AT_HOTEL" ? (
                          <span className="text-charcoal-soft">Nothing online — <strong className="text-marsala">₹{dueAtHotel(paymentMethod, pricing.total).toLocaleString("en-IN")}</strong> payable at the hotel</span>
                        ) : (
                          <span className="text-charcoal-soft">Pay now: <strong className="text-teal">₹{payableNow(paymentMethod, pricing.total).toLocaleString("en-IN")}</strong> — fully settled online</span>
                        )}
                      </div>
                    )}
                  </div>

                                    {/* Coupon code input */}
                  <div>
                    <Label className="mb-1.5 flex items-center gap-1.5 font-display text-xs uppercase tracking-wider text-charcoal-soft">
                      <Tag className="h-3.5 w-3.5" /> Coupon code
                    </Label>
                    {discountInfo ? (
                      <div className="flex items-center justify-between rounded-xl border border-green-300 bg-green-50 p-3">
                        <div>
                          <div className="font-mono text-sm font-bold text-teal">{discountInfo.code}</div>
                          <div className="font-display text-xs text-green-700">{discountInfo.pct}% discount applied</div>
                        </div>
                        <button onClick={clearDiscount} className="grid h-7 w-7 place-items-center rounded-full text-charcoal-soft transition-colors hover:bg-red-100 hover:text-red-600 focus-ring" aria-label="Remove coupon">
                          <XCircle className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <Input
                          placeholder="e.g. RK5OFF-A3X9"
                          value={discountCode}
                          onChange={(e) => setDiscountCode(e.target.value.toUpperCase())}
                          className="bg-white font-mono"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          disabled={discountLoading || !discountCode.trim()}
                          onClick={() => validateDiscount(discountCode)}
                          className="shrink-0 rounded-xl border-teal/30 text-teal hover:bg-teal hover:text-ivory"
                        >
                          {discountLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Apply"}
                        </Button>
                      </div>
                    )}
                    {discountError && <p className="mt-1.5 text-xs text-red-500">{discountError}</p>}
                  </div>
                  
                  {/* Final price summary */}
                  {pricing && selectedRoom && dateRange.from && dateRange.to && (
                    <div className="rounded-2xl border border-teal/30 bg-white p-4">
                      <div className="mb-3 font-serif text-sm font-semibold text-charcoal">
                        Booking summary
                      </div>
                      <div className="mb-3 flex items-center gap-3 border-b border-charcoal/10 pb-3">
                        <div
                          className="h-14 w-14 shrink-0 rounded-lg bg-cover bg-center"
                          style={{
                            backgroundImage: `url(${safeJsonArray<string>(selectedRoom.imageUrls)[0] || "/images/heritage-room.webp"})`,
                          }}
                        />
                        <div>
                          <div className="font-serif text-sm font-semibold text-charcoal">
                            {selectedRoom.name}
                          </div>
                          <div className="font-display text-xs text-charcoal-soft">
                            {dateRange.from.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            {" → "}
                            {dateRange.to.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            {" · "}
                            {nights} {nights === 1 ? "night" : "nights"}
                          </div>
                          <div className="font-display text-xs text-charcoal-soft">
                            {guests.adults} adults{guests.children > 0 ? ` · ${guests.children} children` : ""}
                          </div>
                        </div>
                      </div>
                      <div className="space-y-1.5 font-display text-sm text-charcoal-soft">
                        <Row
                          label={pricing.planCode ? `Room subtotal · ${pricing.planCode} ${pricing.planName || ""}` : "Room subtotal"}
                          value={`₹${pricing.subtotal.toLocaleString("en-IN")}`}
                        />
                        {pricing.extrasTotal > 0 && (
                          <div className="font-display text-[10px] text-charcoal-soft/70">
                            Includes ₹{pricing.extrasTotal.toLocaleString("en-IN")} extra-guest charges ({guests.adults} adults{guests.children > 0 ? ` · ${guests.children} children` : ""}).
                          </div>
                        )}
                        {pricing.discountAmt > 0 && (
                          <Row label={`Discount (${pricing.discountPct}%)`} value={`-₹${pricing.discountAmt.toLocaleString("en-IN")}`} />
                        )}
                        <Row label="GST (5%)" value={`₹${pricing.taxes.toLocaleString("en-IN")}`} />
                        <div className="mt-2 flex items-center justify-between border-t border-charcoal/10 pt-2">
                          <span className="font-serif text-base font-semibold text-charcoal">Total payable</span>
                          <span className="font-serif text-xl font-bold text-teal">
                            ₹{pricing.total.toLocaleString("en-IN")}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex items-start gap-2 rounded-xl border border-marsala/20 bg-marsala/5 p-3">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-marsala" />
                    <p className="font-display text-xs leading-relaxed text-charcoal-soft">
                      Online payments run through Razorpay with server-verified
                      webhooks — we never see or store your card details. Partial
                      Paid collects {PARTIAL_PERCENT}% now and the balance is settled at the
                      front desk. Free cancellation up to 72 hours before check-in.
                    </p>
                  </div>
                </div>
              )}

              {/* STEP 3 — confirmation */}
              {step === 3 && confirmedRef && (
                <div className="flex flex-col items-center py-6 text-center">
                  {/* Diya glow confirmation */}
                  <motion.div
                    initial={{ scale: 0.6, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    className="relative mb-5"
                  >
                    <motion.div
                      animate={{ scale: [1, 1.4, 1], opacity: [0.5, 0, 0.5] }}
                      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
                      className="absolute inset-0 rounded-full bg-gold/30 blur-2xl"
                    />
                    <Diya size={84} className="relative text-gold" />
                  </motion.div>

                  <motion.h3
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.3 }}
                    className="font-serif text-2xl font-semibold text-teal sm:text-3xl"
                  >
                    Your stay is confirmed
                  </motion.h3>
                  <motion.p
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.4 }}
                    className="mt-2 font-display text-sm text-charcoal-soft"
                  >
                    May your Braj yatra be blessed. A confirmation email with
                    your PDF invoice and calendar invite is on its way.
                  </motion.p>

                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="mt-5 w-full max-w-sm rounded-2xl border border-gold/30 bg-white p-4"
                  >
                    <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">
                      Booking reference
                    </div>
                    <div className="font-serif text-2xl font-bold text-teal">
                      {confirmedRef}
                    </div>
                    {selectedRoom && (
                      <div className="mt-3 space-y-1 border-t border-charcoal/10 pt-3 font-display text-xs text-charcoal-soft">
                        <div className="flex justify-between">
                          <span>Room</span>
                          <span className="font-semibold text-charcoal">{selectedRoom.name}</span>
                        </div>
                        {dateRange.from && dateRange.to && (
                          <div className="flex justify-between">
                            <span>Dates</span>
                            <span className="font-semibold text-charcoal">
                              {dateRange.from.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                              {" → "}
                              {dateRange.to.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                            </span>
                          </div>
                        )}
                        {pricing && (
                          <div className="flex justify-between">
                            <span>
                              {paymentMethod === "PARTIAL_PAID"
                                ? `Paid (advance ${PARTIAL_PERCENT}%)`
                                : paymentMethod === "PAY_AT_HOTEL"
                                  ? "Due at hotel"
                                  : "Paid"}
                            </span>
                            <span className="font-semibold text-teal">
                              ₹{(paymentMethod === "PAY_AT_HOTEL"
                                ? dueAtHotel(paymentMethod, pricing.total)
                                : payableNow(paymentMethod, pricing.total)
                              ).toLocaleString("en-IN")}
                            </span>
                          </div>
                        )}
                        {pricing && paymentMethod === "PARTIAL_PAID" && (
                          <div className="flex justify-between">
                            <span>Due at hotel</span>
                            <span className="font-semibold text-marsala">
                              ₹{dueAtHotel(paymentMethod, pricing.total).toLocaleString("en-IN")}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </motion.div>

                  {/* PDF Download buttons */}
                  {confirmedBookingId && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.6 }}
                      className="mt-4 flex flex-wrap justify-center gap-2"
                    >
                      <a
                        href={`/booking-doc/${confirmedBookingId}?type=voucher&token=${confirmedToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-teal/30 bg-teal/5 px-4 py-2 font-display text-xs font-semibold text-teal transition-all hover:bg-teal hover:text-ivory"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Download Voucher
                      </a>
                      <a
                        href={`/booking-doc/${confirmedBookingId}?type=invoice&token=${confirmedToken}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-full border border-gold/30 bg-gold/5 px-4 py-2 font-display text-xs font-semibold text-gold-deep transition-all hover:bg-gold hover:text-charcoal"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        Download Invoice
                      </a>
                    </motion.div>
                  )}
                </div>
              )}
            </div>

            {/* Footer / actions */}
            <div className="flex items-center justify-between gap-3 border-t border-charcoal/10 bg-white px-5 py-4 sm:px-6">
              {step > 0 && step < 3 ? (
                <Button
                  onClick={() => setStep((s) => (s - 1) as 0 | 1 | 2)}
                  variant="outline"
                  className="rounded-full border-charcoal/20 text-charcoal-soft hover:bg-ivory"
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Back
                </Button>
              ) : (
                <div className="font-display text-xs text-charcoal-soft">
                  {step === 3 ? (
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5 text-teal" />
                      Secure · SSL encrypted
                    </span>
                  ) : (
                    <span>Step {step + 1} of {STEPS.length}</span>
                  )}
                </div>
              )}

              {step < 2 && (
                <Button
                  onClick={() => setStep((s) => (s + 1) as 1 | 2)}
                  disabled={step === 0 ? !canProceedDates : !canProceedGuests}
                  className="cta-glow rounded-full bg-gradient-to-r from-gold via-gold-soft to-gold px-6 py-2.5 font-semibold text-charcoal hover:from-gold-deep hover:to-gold disabled:opacity-40"
                >
                  Continue
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              )}
              {step === 2 && (
                <Button
                  onClick={handleConfirm}
                  disabled={submitting}
                  className="cta-glow rounded-full bg-teal px-6 py-2.5 font-semibold text-ivory hover:bg-teal-deep disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                      Confirming…
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="mr-1.5 h-4 w-4" />
                      {paymentMethod === "PAY_AT_HOTEL" ? "Confirm Booking" : "Confirm & Pay"}
                    </>
                  )}
                </Button>
              )}
              {step === 3 && (
                <Button
                  onClick={() => onOpenChange(false)}
                  className="rounded-full bg-teal px-6 py-2.5 font-semibold text-ivory hover:bg-teal-deep"
                >
                  Done
                </Button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span>{label}</span>
      <span className="font-medium text-charcoal">{value}</span>
    </div>
  );
}

function GuestCounter({
  label, value, min, max, onChange,
}: {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-charcoal/10 bg-white p-3">
      <span className="font-serif text-sm font-medium text-charcoal">{label}</span>
      <div className="flex items-center gap-3">
        <button
          onClick={() => onChange(Math.max(min, value - 1))}
          className="grid h-8 w-8 place-items-center rounded-full border border-charcoal/15 text-charcoal transition-colors hover:border-teal hover:bg-teal hover:text-ivory disabled:opacity-40 focus-ring"
          disabled={value <= min}
          aria-label={`Decrease ${label}`}
        >
          –
        </button>
        <span className="w-6 text-center font-serif text-lg font-bold text-teal">{value}</span>
        <button
          onClick={() => onChange(Math.min(max, value + 1))}
          className="grid h-8 w-8 place-items-center rounded-full border border-charcoal/15 text-charcoal transition-colors hover:border-teal hover:bg-teal hover:text-ivory disabled:opacity-40 focus-ring"
          disabled={value >= max}
          aria-label={`Increase ${label}`}
        >
          +
        </button>
      </div>
    </div>
  );
}

