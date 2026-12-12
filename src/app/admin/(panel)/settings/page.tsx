import Link from "next/link";
import { requireStaffPage } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { deliveryZones, manualGateways, products } from "@/server/db/schema";
import { eq } from "drizzle-orm";
import {
  deleteDeliveryZone, deleteManualGateway, saveDeliveryZone, saveManualGateway,
  saveShippingSettings, saveSmtpSettings, saveStorageSettings, saveStoreSettings,
  removeDemoData, saveThemeSettings, sendTestEmail, type SmtpConfig,
} from "@/server/admin/actions";
import { loadRawSetting, loadStoreConfig } from "@/server/settings/load";
import { loadStorageConfig, type StorageConfig } from "@/server/storage";
import { maskSecret } from "@/lib/crypto";
import { AdminEmptyState, Badge, Card, ConfirmButton, FeedbackBanner, Field, PageHeader, SavedBanner, SearchableSelect, checkboxCls, checkboxRowCls, fileInputCls, inputCls, selectCls, textareaCls, SubmitButton } from "@/components/admin/ui";
import { RowEditor } from "@/components/admin/list-ui";
import { MediaPicker } from "@/components/admin/MediaPicker";
import { GuardedForm } from "@/components/admin/guarded-form";
import { StepUpField } from "@/components/admin/step-up-field";
import { CheckoutFieldOrderEditor, DistrictChargesEditor, LogoModeFields, StorageDriverFields, ThemeFields } from "@/components/admin/settings-controls";
import { FONT_OPTIONS } from "@/theme/fonts";
import { SettingsNav } from "@/components/admin/settings-nav";
import { resolveSettingsTab, type SettingsTab } from "@/lib/settings-tabs";
import { SectionBoundary } from "@/components/admin/section-boundary";
import { DemoBanner, DemoDataButton } from "@/components/admin/DemoDataButton";
export const dynamic = "force-dynamic";
export const metadata = { title: "Settings" };

type Tab = SettingsTab;

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<{ tab?: string; saved?: string; storage?: string; smtp?: string; msg?: string; demo?: string }>;
}) {
  await requireStaffPage("owner");
  const sp = await searchParams;
  const tab: Tab = resolveSettingsTab(sp.tab);
  const db = getDb();
  // Each source falls back independently: one failing query/config must
  // never crash the whole Settings page (Boss crash report).
  const [config, zones, gateways, storage, smtp, demoRows] = await Promise.all([
    loadStoreConfig(),
    db.select().from(deliveryZones).limit(200).catch(() => []),
    db.select().from(manualGateways).limit(50).catch(() => []),
    loadStorageConfig().catch((): StorageConfig => ({ driver: "local" })),
    loadRawSetting<SmtpConfig>("smtp").catch(() => null),
    db.select({ id: products.id }).from(products).where(eq(products.isDemo, true)).limit(1).catch(() => []),
  ]);
  const hasDemo = demoRows.length > 0;
  return (
    <div>
      <PageHeader title="Settings" /><SavedBanner saved={sp.saved} />
      {sp.msg && <FeedbackBanner show={sp.msg} message={sp.msg} tone="info" />}
      <div className="max-w-3xl xl:max-w-4xl">
      <SettingsNav tab={tab} />
      <DemoBanner demo={sp.demo} />
      <SectionBoundary key={tab} label="This settings section">
        {tab === "store" && (
          <Card title="Store">
            <GuardedForm action={saveStoreSettings} saveLabel="Save store settings" className="grid gap-3">
              <Field label="Store name" required><input autoComplete="organization" name="storeName" required defaultValue={config.storeName} className={inputCls} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email"><input autoComplete="email" type="email" name="storeEmail" defaultValue={config.storeEmail} className={inputCls} /></Field>
                <Field label="Phone"><input autoComplete="tel" type="tel" name="storePhone" defaultValue={config.storePhone} className={inputCls} /></Field>
              </div>
              <Field label="Order number prefix (optional)" hint="Empty = 261212-0001. With a prefix, e.g. EF, orders look like EF-261212-0001.">
                <input autoComplete="off" name="orderPrefix" maxLength={4} defaultValue={config.orderPrefix} placeholder="No prefix" className={`${inputCls} uppercase`} /></Field>
              <Field label="Address"><input autoComplete="street-address" name="storeAddress" defaultValue={config.storeAddress} className={inputCls} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Currency code"><input name="currencyCode" defaultValue={config.currency.code} className={inputCls} /></Field>
                <Field label="Currency symbol"><input name="currencySymbol" defaultValue={config.currency.symbol} className={inputCls} /></Field>
              </div>
              <label className={checkboxRowCls}>
                <input type="checkbox" name="codEnabled" defaultChecked={config.codEnabled} className={checkboxCls} /> Cash on delivery enabled
              </label>
              <label className={checkboxRowCls}>
                <input type="checkbox" name="trustExchange" defaultChecked={config.trust.exchange} className={checkboxCls} /> Show exchange claim
              </label>
              <label className={checkboxRowCls}>
                <input type="checkbox" name="trustInspect" defaultChecked={config.trust.inspect} className={checkboxCls} /> Show check-before-paying claim
              </label>
              <label className={checkboxRowCls}>
                <input type="checkbox" name="trustDelivery" defaultChecked={config.trust.delivery} className={checkboxCls} /> Show nationwide-delivery claim
              </label>
              <Field label="SEO title"><input name="seoTitle" defaultValue={config.seo.title} className={inputCls} /></Field>
              <Field label="SEO description"><textarea name="seoDescription" rows={2} defaultValue={config.seo.description} className={textareaCls} /></Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Meta Pixel ID"><input autoComplete="off" name="metaPixelId" defaultValue={config.tracking.metaPixelId} className={inputCls} /></Field>
                <Field label="TikTok Pixel ID"><input autoComplete="off" name="tiktokPixelId" defaultValue={config.tracking.tiktokPixelId} className={inputCls} /></Field>
                <Field label="GA4 ID"><input autoComplete="off" name="ga4Id" defaultValue={config.tracking.ga4Id} className={inputCls} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Facebook page URL"><input autoComplete="url" type="url" name="facebookUrl" defaultValue={config.social.facebook} placeholder="https://facebook.com/…" className={inputCls} /></Field>
                <Field label="Instagram URL"><input autoComplete="url" type="url" name="instagramUrl" defaultValue={config.social.instagram} placeholder="https://instagram.com/…" className={inputCls} /></Field>
                <Field label="TikTok URL"><input autoComplete="url" type="url" name="tiktokUrl" defaultValue={config.social.tiktok} placeholder="https://tiktok.com/@…" className={inputCls} /></Field>
                <Field label="YouTube URL"><input autoComplete="url" type="url" name="youtubeUrl" defaultValue={config.social.youtube} placeholder="https://youtube.com/@…" className={inputCls} /></Field>
              </div>
              <Field label="Opening / support hours" hint="Shown on the contact page and footer, e.g. Sat–Thu, 10am–8pm. Leave empty to hide.">
                <input name="openingHours" defaultValue={config.openingHours} className={inputCls} /></Field>
              <p className="text-xs text-muted-foreground">Tracking IDs apply in standalone mode. When EcoMate is connected, tracking follows EcoMate settings.</p>
            </GuardedForm>
          </Card>
        )}
        {tab === "theme" && (
          <Card title="Theme">
            <GuardedForm action={saveThemeSettings} encType="multipart/form-data" saveLabel="Save theme" className="grid gap-3">
              <ThemeFields storeName={config.storeName} brandColor={config.theme.brandColor}
                accentColor={config.theme.accentColor} mode={config.theme.mode} ratio={config.theme.productImageRatio} currencySymbol={config.currency.symbol}>
                <Field label="Font" hint="Curated fonts, loaded automatically. Editorial options use a serif for headings.">
                  <SearchableSelect name="font" options={[...FONT_OPTIONS]} defaultValue={config.theme.font} placeholder="Select font" />
                </Field>
                <LogoModeFields storeName={config.storeName} brand={config.theme} />
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Wide logo upload" hint="Name inside the artwork. Transparent PNG/WebP, wide (e.g. 600×140).">
                    <input name="logoFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className={fileInputCls} /></Field>
                  <Field label="Wide logo — dark mode (optional)" hint="Leave empty to use the light logo in dark mode too.">
                    <input name="logoDarkFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className={fileInputCls} /></Field>
                  <MediaPicker name="logo" label="Wide logo (library)" defaultValue={config.theme.logo} />
                  <MediaPicker name="logoDark" label="Wide logo dark (library)" defaultValue={config.theme.logoDark} />
                  <Field label="Icon / favicon upload" hint="Square mark. Also the browser tab and app icon.">
                    <input name="faviconFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className={fileInputCls} /></Field>
                  <Field label="Icon — dark mode (optional)" hint="Leave empty to use the light icon in dark mode too.">
                    <input name="faviconDarkFile" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/avif" className={fileInputCls} /></Field>
                  <MediaPicker name="favicon" label="Icon / favicon (library)" defaultValue={config.theme.favicon} />
                  <MediaPicker name="faviconDark" label="Icon dark (library)" defaultValue={config.theme.faviconDark} />
                </div>
              </ThemeFields>
            </GuardedForm>
          </Card>
        )}
        {tab === "delivery" && (
          <div className="grid gap-4">
            <Card title="Delivery charges">
              <GuardedForm action={saveShippingSettings} saveLabel="Save delivery" className="grid gap-3">
                <Field label="Shipping mode">
                  <select name="mode" defaultValue={config.shipping.mode} className={selectCls}>
                    <option value="auto_district">Auto by district</option>
                    <option value="options">Customer picks option</option>
                  </select></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={`Default charge (${config.currency.symbol})`}><input name="defaultCharge" type="number" min="0" step="0.01" max="1000000" inputMode="decimal" defaultValue={config.shipping.defaultCharge / 100} className={`${inputCls} tabular-nums`} /></Field>
                  <Field label={`Free delivery above (${config.currency.symbol}, 0 = off)`}><input name="freeDeliveryMin" type="number" min="0" step="0.01" max="1000000" inputMode="decimal" defaultValue={config.shipping.freeDeliveryMin / 100} className={`${inputCls} tabular-nums`} /></Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Field label="Other areas label"><input name="otherAreaLabel" defaultValue={config.shipping.otherAreaLabel} className={inputCls} /></Field>
                  <Field label="Default ETA from"><input name="defaultEtaMin" type="number" min="0" defaultValue={config.shipping.defaultEta.min} className={`${inputCls} tabular-nums`} /></Field>
                  <Field label="to"><input name="defaultEtaMax" type="number" min="0" defaultValue={config.shipping.defaultEta.max} className={`${inputCls} tabular-nums`} /></Field>
                  <Field label="Unit"><select name="defaultEtaUnit" defaultValue={config.shipping.defaultEta.unit} className={selectCls}><option value="days">days</option><option value="hours">hours</option></select></Field>
                </div>
                <DistrictChargesEditor currencySymbol={config.currency.symbol} initial={Object.entries(config.shipping.districtCharges).map(([district, charge]) => ({
                  district, charge, label: config.shipping.districtLabels[district],
                  etaMin: config.shipping.districtEtas[district]?.min, etaMax: config.shipping.districtEtas[district]?.max,
                  etaUnit: config.shipping.districtEtas[district]?.unit, freeMin: config.shipping.districtFreeMins[district],
                }))} />
                <div className="grid grid-cols-1 gap-1 text-sm sm:grid-cols-2">
                  <label className={checkboxRowCls}><input type="checkbox" name="districtEnabled" defaultChecked={config.shipping.districtEnabled} className={checkboxCls} /> District enabled</label>
                  <label className={checkboxRowCls}><input type="checkbox" name="districtRequired" defaultChecked={config.shipping.districtRequired} className={checkboxCls} /> District required</label>
                  <label className={checkboxRowCls}><input type="checkbox" name="thanaEnabled" defaultChecked={config.shipping.thanaEnabled} className={checkboxCls} /> Thana / Upazila enabled</label>
                  <label className={checkboxRowCls}><input type="checkbox" name="thanaRequired" defaultChecked={config.shipping.thanaRequired} className={checkboxCls} /> Thana / Upazila required</label>
                </div>
                <CheckoutFieldOrderEditor initial={config.checkoutFieldOrder} />
                <p className="text-xs text-muted-foreground">Checkout and address forms offer a searchable thana / upazila list for all 64 districts.</p>
              </GuardedForm>
            </Card>
            <Card title={`Delivery zones (${zones.length})`}>
              <p className="mb-3 text-sm text-muted-foreground">Used when shipping mode is “Customer picks option”.</p>
              <div className="grid gap-2">
                {zones.map((z) => (
                  <RowEditor key={z.id} title={z.name} meta={`Charge ${config.currency.symbol}${z.charge / 100}${z.etaMax ? ` · ${z.etaMin ?? z.etaMax}–${z.etaMax} ${z.etaUnit ?? "days"}` : ""}${z.freeMin ? ` · free over ${config.currency.symbol}${z.freeMin / 100}` : ""}`}
                    actions={(
                      <form action={deleteDeliveryZone}>
                        <input type="hidden" name="id" value={z.id} />
                        <ConfirmButton title={`Delete zone “${z.name}”?`} body="Customers will no longer see this delivery option." />
                      </form>
                    )}>
                    <ZoneFields zone={z} currencySymbol={config.currency.symbol} />
                  </RowEditor>
                ))}
                {zones.length === 0 && <AdminEmptyState title="No delivery zones" body="Add zones like Inside Dhaka and Outside Dhaka for options mode." />}
                <div className="border-t border-border pt-4">
                  <h3 className="mb-3 text-sm font-bold">Add zone</h3>
                  <ZoneFields currencySymbol={config.currency.symbol} />
                </div>
              </div>
            </Card>
          </div>
        )}
        {tab === "payment" && (
          <Card title={`Manual payment gateways (${gateways.length})`}>
            <p className="mb-3 text-sm text-muted-foreground">
              Customers pay to the account number shown at checkout and enter the transaction ID.
              {config.ecomateConnected
                ? " EcoMate is connected: payment verification happens in EcoMate and syncs back here."
                : " You verify each payment from the order page."}
            </p>
            <div className="grid gap-2">
              {gateways.map((g) => (
                <RowEditor key={g.id} title={g.name}
                  meta={`${g.accountNumber}${g.accountType ? ` · ${g.accountType}` : ""}`}
                  badge={<Badge tone={g.enabled ? "success" : "neutral"}>{g.enabled ? "On" : "Off"}</Badge>}>
                  <GatewayFields gateway={g} />
                  <form action={deleteManualGateway} className="mt-4 grid gap-3 border-t border-border pt-4">
                    <input type="hidden" name="id" value={g.id} />
                    <StepUpField />
                    <div>
                      <ConfirmButton title={`Delete gateway “${g.name}”?`} body="Customers will no longer see this payment option at checkout." />
                    </div>
                  </form>
                </RowEditor>
              ))}
              {gateways.length === 0 && (
                <AdminEmptyState title="No manual gateways" body="Add bKash or Nagad so customers can pay in advance. Cash on delivery is set in the Store tab." />
              )}
              <div className="border-t border-border pt-4">
                <h3 className="mb-3 text-sm font-bold">Add gateway</h3>
                <GatewayFields />
              </div>
            </div>
          </Card>
        )}
        {tab === "storage" && (
          <Card title="Storage">
            <GuardedForm action={saveStorageSettings} saveLabel="Save & test storage" className="grid gap-3">
              <StorageDriverFields initialDriver={storage.driver}>
                <Field label="Endpoint"><input autoComplete="url" type="url" name="endpoint" defaultValue={storage.endpoint ?? ""} placeholder="https://<account>.r2.cloudflarestorage.com" className={inputCls} /></Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Bucket"><input autoComplete="off" name="bucket" defaultValue={storage.bucket ?? ""} className={inputCls} /></Field>
                  <Field label="Public URL"><input autoComplete="url" type="url" name="publicUrl" defaultValue={storage.publicUrl ?? ""} placeholder="https://cdn.example.com" className={inputCls} /></Field>
                  <Field label="Access key ID"><input autoComplete="off" name="accessKeyId" defaultValue={storage.accessKeyId ?? ""} className={inputCls} /></Field>
                  <Field label="Secret access key"
                    hint={storage.secretAccessKeyEnc
                      ? "A secret is saved (masked above). Leave blank to keep it; type a new one to replace it."
                      : "Encrypted at rest and never shown again after saving."}>
                    <input autoComplete="new-password" name="secretAccessKey" type="password"
                      placeholder={maskSecret(storage.secretAccessKeyEnc) || "Enter secret"} className={inputCls} />
                  </Field>
                </div>
              </StorageDriverFields>
              <StepUpField />
              <p className="text-xs text-muted-foreground">Secrets are encrypted at rest and never shown again. R2 endpoint and public URL must be https. On Cloudflare Workers local storage is not persistent — use R2 there.</p>
            </GuardedForm>
          </Card>
        )}
        {tab === "email" && (
          <Card title="SMTP (account emails only)">
            <p className="mb-3 text-sm text-muted-foreground">Order notifications come from EcoMate. SMTP here is only for account/password emails.</p>
            <GuardedForm action={saveSmtpSettings} saveLabel="Save SMTP" className="grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Host"><input autoComplete="off" name="host" defaultValue={smtp?.host ?? ""} placeholder="smtp.example.com" className={inputCls} /></Field>
                <Field label="Port"><input name="port" type="number" min="1" max="65535" step="1" inputMode="numeric" defaultValue={smtp?.port ?? 587} className={`${inputCls} tabular-nums`} /></Field>
                <Field label="Username"><input autoComplete="username" name="user" defaultValue={smtp?.user ?? ""} className={inputCls} /></Field>
                <Field label="Password"
                  hint={smtp?.passEnc
                    ? "A password is saved (masked above). Leave blank to keep it; type a new one to replace it."
                    : "Encrypted at rest and never shown again after saving."}>
                  <input autoComplete="new-password" name="password" type="password"
                    placeholder={maskSecret(smtp?.passEnc) || "Enter password"} className={inputCls} />
                </Field>
              </div>
              <Field label="From"><input name="from" defaultValue={smtp?.from ?? ""} placeholder="Store <no-reply@example.com>" className={inputCls} /></Field>
              <label className={checkboxRowCls}>
                <input type="checkbox" name="secure" defaultChecked={smtp?.secure ?? false} className={checkboxCls} /> Secure (SSL)
              </label>
              <p className="text-xs text-muted-foreground">Without SSL, STARTTLS is required — credentials are never sent in plaintext.</p>
              <StepUpField />
            </GuardedForm>
            <form action={sendTestEmail} className="mt-4 flex flex-wrap items-end gap-2 border-t border-border pt-4">
              <Field label="Send test email to" className="min-w-52 flex-1">
                <input autoComplete="email" name="to" type="email" placeholder="you@example.com" className={inputCls} />
              </Field>
              <SubmitButton admin variant="outline">Send test</SubmitButton>
            </form>
          </Card>
        )}
        {tab === "data" && (
          <div className="grid gap-4">
            <Card title="Demo data">
              <p className="mb-3 text-sm text-muted-foreground">
                Sample products, categories and pages for previewing the store. Demo data never
                overwrites your own data, and removing it only deletes demo rows.
              </p>
              {hasDemo ? (
                <form action={removeDemoData}>
                  <ConfirmButton label="Remove demo data" confirmLabel="Remove all demo data"
                    title="Remove all demo data?" body="Demo products, categories and content are removed. Your own data is not touched." />
                </form>
              ) : <DemoDataButton />}
            </Card>
            <Card title="More configuration">
              <ul className="grid gap-1 text-sm">
                {([["/admin/content", "Site content & copy"], ["/admin/connection", "EcoMate connection"],
                  ["/admin/users", "Staff & roles"], ["/admin/media", "Media library"],
                  ["/admin/taxonomy", "Categories, brands & tags"], ["/admin/reports", "Reports & exports"]] as const)
                  .map(([href, label]) => (
                    <li key={href}><Link href={href}
                      className="flex min-h-11 items-center justify-between rounded-md px-2 font-medium hover:bg-surface">
                      {label}<span aria-hidden>→</span></Link></li>
                  ))}
              </ul>
            </Card>
          </div>
        )}
      </SectionBoundary>
      </div>
    </div>
  );
}

function ZoneFields({ zone, currencySymbol }: { zone?: typeof deliveryZones.$inferSelect; currencySymbol: string }) {
  return (
    <form action={saveDeliveryZone} className="grid gap-3 sm:grid-cols-2">
      {zone && <input type="hidden" name="id" value={zone.id} />}
      <Field label="Zone name" required>
        <input autoComplete="off" name="name" required defaultValue={zone?.name ?? ""} placeholder="Inside Dhaka" className={inputCls} />
      </Field>
      <Field label={`Charge (${currencySymbol})`} required>
        <input name="charge" type="number" min="0" step="0.01" max="1000000" inputMode="decimal" required
          defaultValue={zone ? zone.charge / 100 : ""} className={`${inputCls} tabular-nums`} />
      </Field>
      <Field label="ETA from"><input name="etaMin" type="number" min="0" defaultValue={zone?.etaMin ?? ""} className={`${inputCls} tabular-nums`} /></Field>
      <Field label="ETA to"><input name="etaMax" type="number" min="0" defaultValue={zone?.etaMax ?? ""} className={`${inputCls} tabular-nums`} /></Field>
      <Field label="ETA unit"><select name="etaUnit" defaultValue={zone?.etaUnit ?? "days"} className={selectCls}><option value="days">days</option><option value="hours">hours</option></select></Field>
      <Field label={`Free above (${currencySymbol}, blank = global)`}><input name="freeMin" type="number" min="0" step="0.01" max="1000000" defaultValue={zone?.freeMin ? zone.freeMin / 100 : ""} className={`${inputCls} tabular-nums`} /></Field>
      <div><SubmitButton admin>{zone ? "Save zone" : "Add zone"}</SubmitButton></div>
    </form>
  );
}

function GatewayFields({ gateway }: { gateway?: typeof manualGateways.$inferSelect }) {
  return (
    <form action={saveManualGateway} className="grid gap-3">
      {gateway && <input type="hidden" name="id" value={gateway.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Gateway name" required>
          <input autoComplete="off" name="name" required defaultValue={gateway?.name ?? ""} placeholder="bKash" className={inputCls} />
        </Field>
        <Field label="Account number" required>
          <input autoComplete="off" type="tel" name="accountNumber" required defaultValue={gateway?.accountNumber ?? ""} placeholder="01XXXXXXXXX" className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Account type">
          <select name="accountType" defaultValue={gateway?.accountType ?? "Personal"} className={selectCls}>
            <option value="Personal">Personal</option><option value="Agent">Agent</option><option value="Merchant">Merchant</option>
          </select>
        </Field>
        <label className={`${checkboxRowCls} self-end`}>
          <input type="checkbox" name="enabled" defaultChecked={gateway?.enabled ?? true} className={checkboxCls} /> Enabled at checkout
        </label>
      </div>
      <Field label="Instructions for customer">
        <input name="instructions" defaultValue={gateway?.instructions ?? ""}
          placeholder="Send money, then enter transaction ID" className={inputCls} />
      </Field>
      <StepUpField />
      <div><SubmitButton admin>{gateway ? "Save gateway" : "Add gateway"}</SubmitButton></div>
    </form>
  );
}
