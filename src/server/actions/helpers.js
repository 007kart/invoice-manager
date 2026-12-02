import * as z from "zod";
import { ServiceError } from "../errors";

/** Turns a zod error into { field: [messages] } for form display. */
export function fieldErrors(error) {
  return z.flattenError(error).fieldErrors;
}

/**
 * Runs a service call. Returns undefined on success, or a { message, values } form state when the call fails
 * in an expected way (not found, forbidden, conflict). Anything unexpected is rethrown.
 */
export async function guarded(fn, values) {
  try {
    await fn();
    return undefined;
  } catch (err) {
    if (err instanceof ServiceError) return { message: err.message, values };
    throw err;
  }
}

export function str(formData, key) {
  return String(formData.get(key) ?? "");
}
