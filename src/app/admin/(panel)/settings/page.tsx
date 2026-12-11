import { requireStaffPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { deliveryZones, manualGateways } from "@/server/db/schema";
import {
  deleteDeliveryZone, deleteManualGateway, saveDeliveryZone, saveManualGateway,
  saveShippingSettings, saveSmtpSettings, saveStorageSettings, saveStoreSettings,
  saveThemeSettings, sendTestEmail, type SmtpConfig,
} from "@/server/admin/actions";
import { loadRawSetting, loadStoreConfig } from "@/server/settings/load";
import { loadStorageConfig } from "@/server/storage";
import { maskSecret } from "@/lib/crypto";
import { Card, ConfirmButton, FeedbackBanner, Field, PageHeader, SavedBanner, SearchableSelect, inputCls, SubmitButton } from "@/components/admin/ui";
import { FONT_OPTIONS } from "@/theme/fonts";
export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; storage?: string; smtp?: string; msg?: string }> }) {
  await requireStaffPage("owner");
  const sp = await searchParams; const db = getDb();
  const [config, zones, gateways, storage, smtp] = await Promise.all([
    loadStoreConfig(), db.select().from(deliveryZones), db.select().from(manualGateways),
    loadStorageConfig(), loadRawSetting<SmtpConfig>("smtp"),
  ]);
  const districtText = Object.entries(config.shipping.districtCharges).map(([d, c]) => `${d}=${c / 100}`).join("\n");
  return <div><PageHeader title="Settings" /><SavedBanner saved={sp.saved} />
    {sp.msg && <FeedbackBanner show={sp.msg} message={sp.msg} tone="info" />}
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Store">
        <form action={saveStoreSettings} className="grid gap-3">
          <Field label="Store name"><input autoComplete="organization" name="storeName" defaultValue={config.storeName} className={inputCls} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Email"><input autoComplete="email" name="storeEmail" defaultValue={config.storeEmail} className={inputCls} /></Field>
            <Field label="Phone"><input autoComplete="tel" name="storePhone" defaultValue={config.storePhone} className={inputCls} /></Field>
          </div>
          <Field label="Address"><input autoComplete="street-address" name="storeAddress" defaultValue={config.storeAddress} className={inputCls} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Currency code"><input name="currencyCode" defaultValue={config.currency.code} className={inputCls} /></Field>
            <Field label="Currency symbol"><input name="currencySymbol" defaultValue={config.currency.symbol} className={inputCls} /></Field>
          </div>
          <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" name="codEnabled" defaultChecked={config.codEnabled} /> Cash on delivery enabled</label>
          <Field label="SEO title"><input name="seoTitle" defaultValue={config.seo.title} className={inputCls} /></Field>
          <Field label="SEO description"><textarea name="seoDescription" rows={2} defaultValue={config.seo.description} className={inputCls} /></Field>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Meta Pixel ID"><input name="metaPixelId" defaultValue={config.tracking.metaPixelId} className={inputCls} /></Field>
            <Field label="TikTok Pixel ID"><input name="tiktokPixelId" defaultValue={config.tracking.tiktokPixelId} className={inputCls} /></Field>
            <Field label="GA4 ID"><input name="ga4Id" defaultValue={config.tracking.ga4Id} className={inputCls} /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Facebook page URL"><input autoComplete="url" name="facebookUrl" defaultValue={config.social.facebook} placeholder="https://facebook.com/..." className={inputCls} /></Field>
            <Field label="Instagram URL"><input autoComplete="url" name="instagramUrl" defaultValue={config.social.instagram} placeholder="https://instagram.com/..." className={inputCls} /></Field>
            <Field label="TikTok URL"><input autoComplete="url" name="tiktokUrl" defaultValue={config.social.tiktok} placeholder="https://tiktok.com/@..." className={inputCls} /></Field>
            <Field label="YouTube URL"><input autoComplete="url" name="youtubeUrl" defaultValue={config.social.youtube} placeholder="https://youtube.com/@..." className={inputCls} /></Field>
          </div>
          <Field label="Opening / support hours" hint="Shown on the contact page and footer, e.g. Sat–Thu, 10am–8pm. Leave empty to hide.">
            <input name="openingHours" defaultValue={config.openingHours} className={inputCls} /></Field>
          <p className="text-xs text-muted-foreground">Tracking IDs apply in standalone mode. When EcoMate is connected, tracking follows EcoMate settings.</p>
          <SubmitButton admin>Save store settings</SubmitButton>
        </form>
      </Card>
      <Card title="Theme">
        <form action={saveThemeSettings} encType="multipart/form-data" className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Brand colour"><input name="brandColor" type="color" defaultValue={config.theme.brandColor} className="min-h-11 w-full rounded-md border border-border-strong bg-background p-1" /></Field>
            <Field label="Accent colour"><input name="accentColor" type="color" defaultValue={config.theme.accentColor} className="min-h-11 w-full rounded-md border border-border-strong bg-background p-1" /></Field>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Colour mode">
              <select name="mode" defaultValue={config.theme.mode} className={inputCls}>
                <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
              </select></Field>
            <Field label="Product image ratio">
              <select name="productImageRatio" defaultValue={config.theme.productImageRatio} className={inputCls}>
                <option value="3 / 4">3:4 portrait</option><option value="1 / 1">1:1 square</option><option value="4 / 5">4:5</option><option value="2 / 3">2:3</option>
              </select></Field>
          </div>
          <Field label="Font" hint="Curated fonts, loaded automatically. Editorial options use a serif for headings."><SearchableSelect name="font" options={[...FONT_OPTIONS]} defaultValue={config.theme.font} placeholder="Select font" /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Logo upload"><input name="logoFile" type="file" accept="image/*" className="text-sm" /></Field>
            <Field label="Favicon upload"><input name="faviconFile" type="file" accept="image/*" className="text-sm" /></Field>
            <Field label="Logo URL"><input autoComplete="url" name="logo" defaultValue={config.theme.logo} className={inputCls} /></Field>
            <Field label="Favicon URL"><input autoComplete="url" name="favicon" defaultValue={config.theme.favicon} className={inputCls} /></Field>
          </div>
          <SubmitButton admin>Save theme</SubmitButton>
        </form>
      </Card>
      <Card title="Delivery">
        <form action={saveShippingSettings} className="grid gap-3">
          <Field label="Shipping mode">
            <select name="mode" defaultValue={config.shipping.mode} className={inputCls}>
              <option value="auto_district">Auto by district</option>
              <option value="options">Customer picks option</option>
            </select></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Default charge (৳)"><input name="defaultCharge" type="number" step="0.01" defaultValue={config.shipping.defaultCharge / 100} className={inputCls} /></Field>
            <Field label="Free delivery above (৳, 0 = off)"><input name="freeDeliveryMin" type="number" step="0.01" defaultValue={config.shipping.freeDeliveryMin / 100} className={inputCls} /></Field>
          </div>
          <Field label="District charges (one per line: District=charge)">
            <textarea name="districtCharges" rows={4} defaultValue={districtText} className={inputCls} placeholder={"Dhaka=60\nChattogram=120"} /></Field>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <label className="flex gap-2"><input type="checkbox" name="districtEnabled" defaultChecked={config.shipping.districtEnabled} /> District enabled</label>
            <label className="flex gap-2"><input type="checkbox" name="districtRequired" defaultChecked={config.shipping.districtRequired} /> District required</label>
            <label className="flex gap-2"><input type="checkbox" name="thanaEnabled" defaultChecked={config.shipping.thanaEnabled} /> Thana enabled</label>
            <label className="flex gap-2"><input type="checkbox" name="thanaRequired" defaultChecked={config.shipping.thanaRequired} /> Thana required</label>
          </div>
          <SubmitButton admin>Save delivery</SubmitButton>
        </form>
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-sm font-bold">Delivery zones (options mode)</p>
          <div className="grid gap-2">
            {zones.map((z) => <form key={z.id} action={saveDeliveryZone} className="flex flex-wrap gap-2">
              <input type="hidden" name="id" value={z.id} />
              <input autoComplete="name" name="name" defaultValue={z.name} className={`${inputCls} max-w-48`} />
              <input name="charge" type="number" step="0.01" defaultValue={z.charge / 100} className={`${inputCls} max-w-28`} />
              <SubmitButton admin variant="outline">Save</SubmitButton></form>)}
            {zones.map((z) => <form key={`d${z.id}`} action={deleteDeliveryZone} className="flex items-center gap-2 text-sm">
              <input type="hidden" name="id" value={z.id} /><span className="min-w-40">{z.name}</span><ConfirmButton /></form>)}
            <form action={saveDeliveryZone} className="flex flex-wrap gap-2">
              <input aria-label="Zone name" autoComplete="off" name="name" required placeholder="Zone name" className={`${inputCls} max-w-48`} />
              <input aria-label="Charge ৳" name="charge" type="number" step="0.01" required placeholder="Charge ৳" className={`${inputCls} max-w-28`} />
              <SubmitButton admin>Add zone</SubmitButton></form>
          </div>
        </div>
      </Card>
      <Card title="Manual payment gateways">
        <div className="grid gap-3">
          {gateways.map((g) => <form key={g.id} action={saveManualGateway} className="grid gap-2 border-b border-border pb-3">
            <input type="hidden" name="id" value={g.id} />
            <div className="flex flex-wrap gap-2">
              <input autoComplete="name" name="name" defaultValue={g.name} className={`${inputCls} max-w-36`} />
              <input aria-label="Account number" autoComplete="off" name="accountNumber" defaultValue={g.accountNumber} className={`${inputCls} max-w-44`} />
              <input aria-label="Personal/Agent" name="accountType" defaultValue={g.accountType ?? ""} placeholder="Personal/Agent" className={`${inputCls} max-w-36`} />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="enabled" defaultChecked={g.enabled} /> On</label>
            </div>
            <input aria-label="Instructions for customer" name="instructions" defaultValue={g.instructions ?? ""} placeholder="Instructions for customer" className={inputCls} />
            <div><SubmitButton admin variant="outline">Save</SubmitButton></div></form>)}
          {gateways.map((g) => <form key={`d${g.id}`} action={deleteManualGateway} className="flex items-center gap-2 text-sm">
            <input type="hidden" name="id" value={g.id} /><span className="min-w-40">{g.name}</span><ConfirmButton /></form>)}
          <form action={saveManualGateway} className="grid gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap gap-2">
              <input aria-label="Gateway name" autoComplete="off" name="name" required placeholder="bKash" className={`${inputCls} max-w-36`} />
              <input aria-label="Account number" autoComplete="off" name="accountNumber" required placeholder="01XXXXXXXXX" className={`${inputCls} max-w-44`} />
              <input aria-label="Personal" name="accountType" placeholder="Personal" className={`${inputCls} max-w-36`} />
              <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="enabled" defaultChecked /> On</label>
            </div>
            <input aria-label="Send money, then enter transaction ID" name="instructions" placeholder="Send money, then enter transaction ID" className={inputCls} />
            <SubmitButton admin>Add gateway</SubmitButton>
          </form>
        </div>
      </Card>
      <Card title="Storage">
        <form action={saveStorageSettings} className="grid gap-3">
          <Field label="Driver">
            <select name="driver" defaultValue={storage.driver} className={inputCls}>
              <option value="local">Local storage (default)</option>
              <option value="r2">Cloudflare R2 / S3 compatible</option>
            </select></Field>
          <Field label="Endpoint"><input autoComplete="url" name="endpoint" defaultValue={storage.endpoint ?? ""} placeholder="https://<account>.r2.cloudflarestorage.com" className={inputCls} /></Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Bucket"><input name="bucket" defaultValue={storage.bucket ?? ""} className={inputCls} /></Field>
            <Field label="Public URL"><input autoComplete="url" name="publicUrl" defaultValue={storage.publicUrl ?? ""} placeholder="https://cdn.example.com" className={inputCls} /></Field>
            <Field label="Access key ID"><input name="accessKeyId" defaultValue={storage.accessKeyId ?? ""} className={inputCls} /></Field>
            <Field label="Secret access key"><input autoComplete="current-password" name="secretAccessKey" type="password" placeholder={maskSecret(storage.secretAccessKeyEnc) || "Enter secret"} className={inputCls} /></Field>
          </div>
          <p className="text-xs text-muted-foreground">Secrets are encrypted at rest and never shown again. On Cloudflare Workers local storage is not persistent — use R2 there.</p>
          <SubmitButton admin>Save & test storage</SubmitButton>
        </form>
      </Card>
      <Card title="SMTP (account emails only)">
        <p className="mb-3 text-xs text-muted-foreground">Order notifications come from EcoMate. SMTP here is only for account/password emails.</p>
        <form action={saveSmtpSettings} className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Host"><input name="host" defaultValue={smtp?.host ?? ""} className={inputCls} /></Field>
            <Field label="Port"><input name="port" type="number" defaultValue={smtp?.port ?? 587} className={inputCls} /></Field>
            <Field label="Username"><input name="user" defaultValue={smtp?.user ?? ""} className={inputCls} /></Field>
            <Field label="Password"><input autoComplete="current-password" name="password" type="password" placeholder={maskSecret(smtp?.passEnc) || "Enter password"} className={inputCls} /></Field>
          </div>
          <Field label="From"><input name="from" defaultValue={smtp?.from ?? ""} placeholder="Store <no-reply@example.com>" className={inputCls} /></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="secure" defaultChecked={smtp?.secure ?? false} /> Secure (SSL)</label>
          <SubmitButton admin>Save SMTP</SubmitButton>
        </form>
        <form action={sendTestEmail} className="mt-3 flex gap-2">
          <input aria-label="Send test to…" autoComplete="email" name="to" type="email" placeholder="Send test to…" className={inputCls} />
          <SubmitButton admin variant="outline">Send test</SubmitButton>
        </form>
      </Card>
    </div></div>;
}
