import { notFound } from "next/navigation";
export const dynamic = "force-dynamic";
/** Unknown /admin/* paths render the panel 404 inside the admin shell. */
export default function AdminCatchAll() { notFound(); }
