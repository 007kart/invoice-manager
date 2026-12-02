"use server";

import { revalidatePath } from "next/cache";
import { ROLES } from "@/lib/constants";
import { createUserSchema, settingsSchema } from "@/lib/validation";
import { requireUser, toContext } from "../auth";
import { updateSettings } from "../services/organization";
import { changeRole, createTeamMember, removeMember } from "../services/users";
import { fieldErrors, guarded, str } from "./helpers";

export async function addMember(_prev, formData) {
  const user = await requireUser();
  const raw = { name: str(formData, "name"), email: str(formData, "email"), password: str(formData, "password"), role: str(formData, "role") };
  const values = { name: raw.name, email: raw.email, role: raw.role };
  const parsed = createUserSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const failure = await guarded(() => createTeamMember(toContext(user), parsed.data), values);
  if (failure) return failure;
  revalidatePath("/team");
  return { ok: true, message: `${parsed.data.name} was added. Share the password with them securely.` };
}

export async function setRole(userId, role) {
  const user = await requireUser();
  if (!ROLES.includes(role)) return { message: "Choose a valid role." };
  const failure = await guarded(() => changeRole(toContext(user), userId, role));
  revalidatePath("/team");
  return failure ?? { ok: true };
}

export async function removeUser(userId) {
  const user = await requireUser();
  const failure = await guarded(() => removeMember(toContext(user), userId));
  revalidatePath("/team");
  return failure ?? { ok: true };
}

export async function saveSettings(_prev, formData) {
  const user = await requireUser();
  const raw = {
    name: str(formData, "name"),
    address: str(formData, "address"),
    taxId: str(formData, "taxId"),
    currency: str(formData, "currency"),
    invoicePrefix: str(formData, "invoicePrefix"),
  };
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values: raw };

  const failure = await guarded(() => updateSettings(toContext(user), parsed.data), raw);
  if (failure) return failure;
  revalidatePath("/", "layout");
  return { ok: true, message: "Settings saved.", values: raw };
}
