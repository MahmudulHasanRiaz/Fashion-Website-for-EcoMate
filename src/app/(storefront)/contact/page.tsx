import { activeBlocks } from "@/server/content/queries";
import { loadStoreConfig } from "@/server/settings/load";
export const dynamic = "force-dynamic";
export default async function ContactPage() {
  const [config, locations] = await Promise.all([loadStoreConfig(), activeBlocks("location")]);
  return <div className="mx-auto max-w-3xl px-4 py-10">
    <h1 className="text-3xl font-bold">Contact us</h1>
    <div className="mt-6 grid gap-2 text-sm">
      {config.storePhone && <p>Phone: <a className="font-semibold underline" href={`tel:${config.storePhone}`}>{config.storePhone}</a></p>}
      {config.storeEmail && <p>Email: <a className="font-semibold underline" href={`mailto:${config.storeEmail}`}>{config.storeEmail}</a></p>}
      {config.storeAddress && <p>{config.storeAddress}</p>}
    </div>
    {locations.length > 0 && <section className="mt-10"><h2 className="text-xl font-bold">Our stores</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {locations.map((l) => <div key={l.id} className="rounded-xl border border-border p-4">
          <p className="font-semibold">{l.title}</p>{l.body && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{l.body}</p>}</div>)}
      </div></section>}
  </div>;
}
