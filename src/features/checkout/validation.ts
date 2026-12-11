import { BD_PHONE_HINT, isValidBdPhone } from "@/lib/phone";
import { canonicalThana } from "./districts";

export type CheckoutField =
  | "name"
  | "phone"
  | "district"
  | "thana"
  | "address"
  | "shippingOption"
  | "payment"
  | "transactionId"
  | "senderNumber";

export interface CheckoutFieldInput {
  name: string;
  phone: string;
  district: string;
  thana: string;
  address: string;
  districtRequired: boolean;
  thanaRequired: boolean;
  payment: "cod" | "manual";
  hasGateway: boolean;
  transactionId: string;
  senderNumber: string;
}

export type CheckoutErrors = Partial<Record<CheckoutField, string>>;

/** Field order on the page — used to scroll to the first error. */
export const CHECKOUT_FIELD_ORDER: CheckoutField[] = [
  "name",
  "phone",
  "district",
  "thana",
  "address",
  "transactionId",
  "senderNumber",
];

export function validateCheckout(input: CheckoutFieldInput): CheckoutErrors {
  const errors: CheckoutErrors = {};
  if (!input.name.trim()) errors.name = "Please enter your name";
  if (!isValidBdPhone(input.phone)) errors.phone = BD_PHONE_HINT;
  if (input.districtRequired && !input.district) errors.district = "Please select your district";
  if (input.thanaRequired && !input.thana.trim())
    errors.thana = "Please select your thana / upazila";
  else if (input.district && input.thana.trim() && !canonicalThana(input.district, input.thana))
    errors.thana = "Please select a thana / upazila from your district";
  if (!input.address.trim()) errors.address = "Please enter your full address";
  if (input.payment === "manual") {
    if (!input.hasGateway) errors.payment = "Mobile banking is not available right now";
    if (!input.transactionId.trim()) errors.transactionId = "Please enter the transaction ID";
    // Sender is required server-side (place-order) — client must match, or
    // the shopper only learns after submitting.
    if (!input.senderNumber.trim())
      errors.senderNumber = "Please enter the number you sent the money from";
    else if (!isValidBdPhone(input.senderNumber)) errors.senderNumber = BD_PHONE_HINT;
  }
  return errors;
}

export function firstErrorField(errors: CheckoutErrors): CheckoutField | null {
  return CHECKOUT_FIELD_ORDER.find((f) => errors[f]) ?? null;
}
