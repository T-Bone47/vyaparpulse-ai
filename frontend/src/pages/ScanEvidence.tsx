import { linePaise } from '../utils/money.ts';
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, FileText, Loader2, Plus, X } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { native, recognizeImage } from '../services/recognition';
import { parseInvoiceText, emptyLine, roundPrice } from '../engine/ocrEngine';
import { localDay, productKey, unitKey } from '../engine/liveEconomics';
import { formatRupees } from '../utils/format';
import type { SupplierInvoiceType } from '../types';

type Line = SupplierInvoiceType['lines'][number];
const field = 'w-full mt-1 text-base p-2.5 bg-vp-surface rounded-xl border border-vp-line text-vp-ink';
const primary = 'flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-vp-brand font-bold text-white disabled:opacity-50';
const secondary = 'flex items-center justify-center gap-2 w-full py-3.5 rounded-xl border border-vp-line bg-vp-surface text-vp-ink font-semibold';

export function ScanEvidence() {
  const navigate = useNavigate();
  const { addSupplierInvoice, sakshamAnalyses } = useApp();
  const [invoice, setInvoice] = React.useState<SupplierInvoiceType | null>(null);
  const [status, setStatus] = React.useState<'idle' | 'reading' | 'saving' | 'saved'>('idle');
  const [message, setMessage] = React.useState('');
  const [raw, setRaw] = React.useState('');
  const camera = React.useRef<HTMLInputElement>(null);
  const gallery = React.useRef<HTMLInputElement>(null);
  const total = roundPrice(invoice?.lines.reduce((sum, line) => sum + line.totalAmount, 0) ?? 0);

  function edit(text = '') {
    const draft = parseInvoiceText(text);
    setRaw(text);
    setMessage(text && !draft.lines.length ? 'No item rows recognised. Enter the items below or try another image.' : '');
    if (!draft.lines.length) draft.lines.push(emptyLine());
    setInvoice(draft);
    setStatus('idle');
  }

  async function read(image: string | Blob) {
    setMessage('');
    setStatus('reading');
    try {
      const text = (await recognizeImage(image)).trim();
      if (!text) throw new Error();
      edit(text);
    } catch {
      setMessage('Could not read this image. Try a clear photo under 10 MB or enter the invoice manually.');
      setStatus('idle');
    }
  }

  async function capture() {
    if (!native) return camera.current?.click();
    try {
      const { Camera: CapCamera, CameraResultType, CameraSource } = await import('@capacitor/camera');
      const photo = await CapCamera.getPhoto({ source: CameraSource.Camera, resultType: CameraResultType.DataUrl, quality: 90, width: 2000 });
      if (photo.dataUrl) await read(photo.dataUrl);
    } catch {
      setMessage('Camera closed. You can retry or upload an image.');
    }
  }

  function choose(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) void read(file);
  }

  function change(index: number, patch: Partial<Line>) {
    if (!invoice) return;
    const lines = [...invoice.lines];
    const line = { ...lines[index], ...patch };
    lines[index] = { ...line, totalAmount: linePaise(line.quantity, line.unitPrice) / 100 };
    setInvoice({ ...invoice, lines });
    setMessage('');
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!invoice || status !== 'idle') return;
    const lines = invoice.lines.map(line => ({
      ...line, unit: unitKey(line.unit), productName: line.productName.trim(),
    }));
    if (!invoice.supplierName.trim() || invoice.lines.some(line => !line.unit.trim()) || !Number.isFinite(total) || lines.some(line =>
      !productKey(line.productName) || line.quantity <= 0 || line.unitPrice <= 0 || line.totalAmount <= 0)) {
      return setMessage('Check the supplier, product names, quantities and prices.');
    }
    const units = new Map(sakshamAnalyses.map(({ product }) => [productKey(product.name), product.unit]));
    for (const line of lines) {
      const key = productKey(line.productName);
      const unit = units.get(key);
      if (unit && unit !== 'unit' && unit !== line.unit) {
        return setMessage(`${line.productName} is tracked in ${unit}. Use that unit or enter a different product name.`);
      }
      units.set(key, line.unit);
    }
    setStatus('saving');
    try {
      await addSupplierInvoice({ ...invoice, lines, supplierName: invoice.supplierName.trim(),
        invoiceNumber: invoice.invoiceNumber?.trim(), grandTotal: total });
      setStatus('saved');
      setMessage('');
    } catch (error) {
      setStatus('idle');
      setMessage(error instanceof Error ? error.message : 'Could not save this invoice. Please try again.');
    }
  }

  function reset() {
    setInvoice(null);
    setStatus('idle');
    setRaw('');
    setMessage('');
  }

  const savedProducts = sakshamAnalyses.filter(a => a.invoices.some(bill => bill.id === invoice?.id));
  return (
    <div className="flex flex-col h-full overflow-y-auto bg-vp-bg text-vp-ink">
      <header className="sticky top-0 z-10 bg-vp-surface border-b border-vp-line px-4 pt-safe-top">
        <div className="flex items-center gap-3 h-14">
          <button aria-label="Back" onClick={() => navigate(-1)} className="p-2 -ml-2"><ArrowLeft size={22} /></button>
          <h1 className="text-lg font-bold">{invoice && status !== 'saved' ? 'Review purchase' : 'Supplier invoice'}</h1>
        </div>
      </header>
      <div className="px-5 py-6 space-y-5 pb-10">
        {status === 'reading' ? (
          <p role="status" className="py-16 text-center"><Loader2 className="mx-auto mb-4 animate-spin" />Reading invoice on this device…</p>
        ) : status === 'saved' ? (
          <section className="space-y-4">
            <CheckCircle2 size={40} className="text-vp-brand" />
            <h2 className="font-bold text-2xl">Purchase saved</h2>
            <p>{invoice?.supplierName} · {formatRupees(total, { decimals: true })}</p>
            {savedProducts.map(({ product }) => (
              <p key={product.id} className="flex gap-3 justify-between border-b border-vp-line py-2">
                <span>{product.name}</span><strong>{product.currentStock} {product.unit} left</strong>
              </p>
            ))}
            <button className={primary} onClick={() => navigate('/memory')}>View economic memory</button>
            <button className={secondary} onClick={reset}>Add another invoice</button>
          </section>
        ) : !invoice ? (
          <section className="space-y-4">
            <FileText className="text-vp-brand mt-6" size={40} />
            <h2 className="text-2xl font-bold">Add a purchase</h2>
            <p className="text-sm leading-relaxed text-vp-ink-2">Take a clear photo of the entire invoice. Check each item before saving to update your stock and supplier prices.</p>
            <button className={primary} onClick={capture}><Camera size={19} />Use camera</button>
            <button className={secondary} onClick={() => gallery.current?.click()}>Upload image</button>
            <button className={secondary} onClick={() => edit()}>Enter manually</button>
            <input hidden type="file" ref={camera} accept="image/*" capture="environment" onChange={choose} />
            <input hidden type="file" ref={gallery} accept="image/*" onChange={choose} />
            {message && <p role="alert" className="text-sm text-vp-ink-2">{message}</p>}
          </section>
        ) : (
          <form onSubmit={save} className="space-y-4 text-sm">
            <p className="text-vp-ink-2">Match the name and unit used for sales. Check quantities and unit prices against the original invoice.</p>
            {raw && <details><summary className="font-semibold">Recognised text</summary><pre className="whitespace-pre-wrap break-words text-xs py-3">{raw}</pre></details>}
            <label className="block">Supplier<input required className={field} value={invoice.supplierName} onChange={e => setInvoice({ ...invoice, supplierName: e.target.value })} /></label>
            <div className="grid grid-cols-2 gap-3">
              <label>Invoice no.<input className={field} value={invoice.invoiceNumber ?? ''} onChange={e => setInvoice({ ...invoice, invoiceNumber: e.target.value })} /></label>
              <label>Date<input required type="date" max={localDay()} className={field} value={invoice.invoiceDate} onChange={e => setInvoice({ ...invoice, invoiceDate: e.target.value })} /></label>
            </div>
            <datalist id="catalog">{sakshamAnalyses.map(({product}) => <option key={product.id} value={product.name} />)}</datalist>
            {invoice.lines.map((line, index) => (
              <fieldset key={index} className="rounded-2xl border border-vp-line p-3 space-y-3">
                <div className="flex items-end gap-2">
                  <label className="flex-1">Product<input className={field} required list="catalog" value={line.productName} onChange={e => {
                    const productName = e.target.value;
                    const match = sakshamAnalyses.find(a => productKey(a.product.name) === productKey(productName));
                    change(index, { productName, unit: match?.product.unit ?? line.unit });
                  }} /></label>
                  {invoice.lines.length > 1 && <button aria-label="Remove product" type="button" className="p-3" onClick={() => setInvoice({ ...invoice, lines: invoice.lines.filter((_, i) => i !== index) })}><X size={18} /></button>}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <label>Quantity<input required type="number" inputMode="decimal" min="0.001" step="0.001" className={field} value={line.quantity || ''} onChange={e => change(index, { quantity: Number(e.target.value) })} /></label>
                  <label>Unit<input required className={field} value={line.unit} onChange={e => change(index, { unit: e.target.value })} /></label>
                  <label>Rate (₹)<input required type="number" inputMode="decimal" min="0.01" step="0.01" className={field} value={line.unitPrice || ''} onChange={e => change(index, { unitPrice: Number(e.target.value) })} /></label>
                </div>
              </fieldset>
            ))}
            <button type="button" className={secondary} onClick={() => setInvoice({ ...invoice, lines: [...invoice.lines, emptyLine()] })}><Plus size={18} />Add product</button>
            <p className="font-bold text-lg flex justify-between">Item total <span>{formatRupees(total, { decimals: true })}</span></p>
            {message && <p role="alert" className="text-sm text-vp-ink-2">{message}</p>}
            <button type="submit" className={primary} disabled={status === 'saving'}>{status === 'saving' ? 'Saving…' : 'Confirm purchase'}</button>
            <button type="button" className={secondary} disabled={status === 'saving'} onClick={reset}>Start over</button>
          </form>
        )}
      </div>
    </div>
  );
}
