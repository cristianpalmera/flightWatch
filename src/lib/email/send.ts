import type { Decision, FlightQuote } from "@/lib/types";
import type { Trip } from "@prisma/client";
import { alertEmailHtml, finalEmailHtml } from "./templates";

// EMAIL_PROVIDER=mock → imprime a consola (desarrollo)
// EMAIL_PROVIDER=resend → envía de verdad

async function deliver(to: string, subject: string, html: string): Promise<void> {
  if (process.env.EMAIL_PROVIDER !== "resend") {
    console.log(`[email MOCK] para: ${to}\n  asunto: ${subject}`);
    return;
  }

  const { Resend } = await import("resend");
  const resend = new Resend(process.env.RESEND_API_KEY);
  const from = process.env.EMAIL_FROM;
  if (!process.env.RESEND_API_KEY || !from)
    throw new Error("RESEND_API_KEY / EMAIL_FROM no configurados");

  const { error } = await resend.emails.send({ from, to, subject, html });
  if (error) throw new Error(`Resend: ${error.message}`);
}

export async function sendAlertEmail(to: string, trip: Trip, d: Decision): Promise<void> {
  const { subject, html } = alertEmailHtml(trip, d);
  await deliver(to, subject, html);
}

export async function sendFinalEmail(
  to: string,
  trip: Trip,
  minPriceObserved: number,
  current: FlightQuote
): Promise<void> {
  const { subject, html } = finalEmailHtml(trip, minPriceObserved, current);
  await deliver(to, subject, html);
}
