"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStaff } from "@/server/auth/session";
import { MAX_MEDIA_FILES_PER_UPLOAD } from "./logic";
import {
  deleteAsset, listAssets, toDto, updateAssetAlt, uploadAsset, type MediaAssetDto,
} from "./service";

/** Media library permissions: owner + manager upload/delete/edit.
 *  Staff cannot use the library (matches product/content editing role). */
async function guard() {
  const staff = await requireStaff("manager");
  if (!staff) redirect("/admin/login");
  return staff;
}

const filesOf = (f: FormData) =>
  f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0)
    .slice(0, MAX_MEDIA_FILES_PER_UPLOAD);

/* ---- Picker API (called from MediaPicker, returns data) ---- */
export async function listMediaForPicker(search = ""): Promise<MediaAssetDto[]> {
  await guard();
  return (await listAssets(search, 120)).map(toDto);
}

export async function uploadMediaForPicker(
  f: FormData,
): Promise<{ assets: MediaAssetDto[]; errors: string[] }> {
  const staff = await guard();
  const assets: MediaAssetDto[] = []; const errors: string[] = [];
  for (const file of filesOf(f)) {
    try { assets.push(toDto(await uploadAsset(file, staff.id))); }
    catch (e) { errors.push(`${file.name}: ${e instanceof Error ? e.message : "Upload failed."}`); }
  }
  if (!assets.length && !errors.length) errors.push("Choose at least one image.");
  revalidatePath("/admin/media");
  return { assets, errors };
}

/* ---- Media page form actions (redirect with feedback) ---- */
export async function uploadMedia(f: FormData) {
  const staff = await guard();
  const files = filesOf(f);
  if (!files.length) redirect("/admin/media?error=Choose%20at%20least%20one%20image.");
  let saved = 0; const errors: string[] = [];
  for (const file of files) {
    try { await uploadAsset(file, staff.id); saved++; }
    catch (e) { errors.push(`${file.name}: ${e instanceof Error ? e.message : "Upload failed."}`); }
  }
  revalidatePath("/admin/media");
  if (errors.length)
    redirect(`/admin/media?error=${encodeURIComponent(`${saved} uploaded. ${errors.join(" ")}`)}`);
  redirect("/admin/media?saved=1");
}

export async function deleteMedia(f: FormData) {
  await guard();
  const result = await deleteAsset(String(f.get("id") ?? "")).catch((e: unknown) => ({
    ok: false as const,
    error: e instanceof Error ? e.message : "Delete failed.",
  }));
  revalidatePath("/admin/media");
  if (!result.ok)
    redirect(`/admin/media?error=${encodeURIComponent(result.error)}`);
  redirect("/admin/media?saved=1");
}

export async function saveMediaAlt(f: FormData) {
  await guard();
  await updateAssetAlt(String(f.get("id") ?? ""), f.get("alt"));
  revalidatePath("/admin/media");
  redirect("/admin/media?saved=1");
}
