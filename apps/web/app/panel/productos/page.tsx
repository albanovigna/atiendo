'use client';

import { FormEvent, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { formatPesos } from '@/lib/format';

type Product = {
  id: string;
  name: string;
  description: string;
  sku: string;
  priceAmount: number;
  stock: number;
  active: boolean;
};

const empty = { name: '', description: '', sku: '', priceAmount: '', stock: '' };

export default function ProductsPage() {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState<string | null>(null);

  function load() {
    return api<Product[]>('owner/products').then(setProducts);
  }

  useEffect(() => {
    void load().catch((caught: unknown) => setError(caught instanceof Error ? caught.message : 'Error'));
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await api('owner/products', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          description: form.description,
          sku: form.sku,
          priceAmount: Number(form.priceAmount),
          stock: Number(form.stock),
          active: true,
        }),
      });
      setForm(empty);
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pude crear el producto.');
    }
  }

  async function save(product: Product, patch: Partial<Product>) {
    setError(null);
    const next = { ...product, ...patch };
    try {
      await api(`owner/products/${product.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: next.name,
          description: next.description,
          sku: next.sku,
          priceAmount: Number(next.priceAmount),
          stock: Number(next.stock),
          active: next.active,
        }),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No pude guardar el producto.');
    }
  }

  return (
    <section>
      <h1 className="serif text-4xl font-medium">Productos</h1>
      <p className="mt-1 text-sm text-muted">Precios en pesos, sin centavos. El agente lee este catálogo.</p>
      {error ? <p className="mt-2 text-sm text-clay">{error}</p> : null}
      <form onSubmit={create} className="mt-4 grid gap-2 rounded-3xl border border-line bg-card p-4 md:grid-cols-6">
        <input required aria-label="Nombre" placeholder="Nombre" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="rounded-2xl border border-line bg-paper px-3 py-2 text-sm md:col-span-2" />
        <input required aria-label="SKU" placeholder="SKU" value={form.sku} onChange={(event) => setForm({ ...form, sku: event.target.value })} className="rounded-2xl border border-line bg-paper px-3 py-2 text-sm" />
        <input required aria-label="Precio" type="number" min={0} placeholder="Precio" value={form.priceAmount} onChange={(event) => setForm({ ...form, priceAmount: event.target.value })} className="rounded-2xl border border-line bg-paper px-3 py-2 text-sm" />
        <input required aria-label="Stock" type="number" min={0} placeholder="Stock" value={form.stock} onChange={(event) => setForm({ ...form, stock: event.target.value })} className="rounded-2xl border border-line bg-paper px-3 py-2 text-sm" />
        <button type="submit" className="rounded-full bg-moss px-3 py-2 text-sm text-white">
          Agregar
        </button>
        <input aria-label="Descripción" placeholder="Descripción" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} className="rounded-2xl border border-line bg-paper px-3 py-2 text-sm md:col-span-6" />
      </form>
      <ul className="mt-4 space-y-3">
        {products?.map((product) => (
          <li key={product.id} className="grid items-center gap-3 rounded-3xl border border-line bg-card p-4 md:grid-cols-[1.4fr_0.6fr_0.5fr_auto]">
            <div>
              <p className="font-medium">
                {product.name} <span className="text-xs text-muted">{product.sku}</span>
              </p>
              <p className="text-sm text-muted">{product.active ? formatPesos(product.priceAmount) : 'Inactivo'}</p>
            </div>
            <label className="text-xs text-muted">
              Precio
              <input
                type="number"
                min={0}
                defaultValue={product.priceAmount}
                key={`${product.id}-price-${product.priceAmount}`}
                onBlur={(event) => {
                  const priceAmount = Number(event.target.value);
                  if (priceAmount !== product.priceAmount) void save(product, { priceAmount });
                }}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-2 py-1 text-sm"
              />
            </label>
            <label className="text-xs text-muted">
              Stock
              <input
                type="number"
                min={0}
                defaultValue={product.stock}
                key={`${product.id}-stock-${product.stock}`}
                onBlur={(event) => {
                  const stock = Number(event.target.value);
                  if (stock !== product.stock) void save(product, { stock });
                }}
                className="mt-1 w-full rounded-xl border border-line bg-paper px-2 py-1 text-sm"
              />
            </label>
            <button type="button" onClick={() => void save(product, { active: !product.active })} className="rounded-full border border-line px-3 py-2 text-sm">
              {product.active ? 'Desactivar' : 'Activar'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
