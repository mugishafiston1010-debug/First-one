"use server";
import { timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { hashPassword, startSession } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { clientIp, hashIp, tooMany } from "@/lib/rate-limit";
import { fieldErrors, formObject, setupSchema } from "@/lib/validation";
import type { FormState } from "./public";

/** First start online: create the owner account. Works only while no admin exists. */
export async function runSetup(_: FormState, fd: FormData): Promise<FormState> {
  if (tooMany(`setup:${hashIp(await clientIp())}`, 10, 3600 * 1000)) return { message: "Too many tries. Wait one hour." };
  if (await db.adminUser.findFirst({ select: { id: true } })) return { message: "Setup is already done. Use Team sign-in." };
  const { name, email } = formObject(fd);
  const values = { name, email };
  const p = setupSchema.safeParse(formObject(fd));
  if (!p.success) return { errors: fieldErrors(p.error), values };
  const want = Buffer.from(process.env.SETUP_TOKEN ?? "");
  const got = Buffer.from(p.data.token.trim());
  if (want.length < 16 || want.length !== got.length || !timingSafeEqual(want, got)) return { errors: { token: "Wrong setup code" }, values };
  const admin = await db.adminUser.create({ data: { email: p.data.email, name: p.data.name, role: "OWNER", passwordHash: await hashPassword(p.data.password) } });
  await audit(admin.id, "setup", "AdminUser", admin.id);
  await startSession(admin);
  redirect("/admin/settings");
}
