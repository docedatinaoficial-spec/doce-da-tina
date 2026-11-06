import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { PRODUCT_CATEGORIES, YIELD_UNITS, decimalText, parseDecimal, validateProduct, productError, type ProductForm as Form } from '@/lib/product-recipe';

export function ProductForm({ product, products, onClose }: { product: Tables<'products'> | null; products: Tables<'products'>[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [error, setError] = useState('');
  const [form, setForm] = useState<Form>(product ? {
    name: product.name, category: product.category, yield_quantity: decimalText(product.yield_quantity), yield_unit: product.yield_unit,
    selling_price: decimalText(product.selling_price), prep_time_minutes: decimalText(product.prep_time_minutes), notes: product.notes ?? '',
  } : { name: '', category: '', yield_quantity: '', yield_unit: '', selling_price: '', prep_time_minutes: '', notes: '' });
  const save = useMutation({
    mutationFn: async () => {
      const payload = { name: form.name.trim(), category: form.category, yield_quantity: parseDecimal(form.yield_quantity), yield_unit: form.yield_unit,
        selling_price: form.selling_price.trim() ? parseDecimal(form.selling_price) : null,
        prep_time_minutes: form.prep_time_minutes.trim() ? Number(form.prep_time_minutes) : null, notes: form.notes.trim() || null };
      const result = product ? await supabase.from('products').update(payload).eq('id', product.id).select('id').single()
        : await supabase.from('products').insert(payload).select('id').single();
      if (result.error) throw result.error;
    },
    onSuccess: () => { toast.success(product ? 'Produto atualizado.' : 'Produto cadastrado.'); qc.invalidateQueries({ queryKey: ['products'] }); onClose(); },
    onError: e => setError(productError(e)),
  });
  const submit = (e: FormEvent) => { e.preventDefault(); const message = validateProduct(form, products, product?.id); setError(message ?? ''); if (!message) save.mutate(); };
  const set = (key: keyof Form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [key]: e.target.value }));
  const selectClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
  return <Dialog open onOpenChange={o => { if (!o && !save.isPending) onClose(); }}><DialogContent className="max-h-[90dvh] overflow-y-auto">
    <DialogHeader><DialogTitle>{product ? 'Editar produto' : 'Novo produto'}</DialogTitle><DialogDescription>Dados do produto</DialogDescription></DialogHeader>
    <form noValidate onSubmit={submit} className="grid gap-3"><fieldset disabled={save.isPending} className="grid gap-3">
      <div className="grid gap-1.5"><Label htmlFor="p-name">Nome *</Label><Input id="p-name" value={form.name} onChange={set('name')} maxLength={150}/></div>
      <div className="grid gap-1.5"><Label htmlFor="p-category">Categoria *</Label><select id="p-category" className={selectClass} value={form.category} onChange={set('category')}><option value="">Escolha…</option>{PRODUCT_CATEGORIES.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></div>
      <div className="grid sm:grid-cols-2 gap-3"><div className="grid gap-1.5"><Label htmlFor="p-yield">Rendimento *</Label><Input id="p-yield" inputMode="decimal" value={form.yield_quantity} onChange={set('yield_quantity')}/></div>
      <div className="grid gap-1.5"><Label htmlFor="p-unit">Unidade de rendimento *</Label><select id="p-unit" className={selectClass} value={form.yield_unit} onChange={set('yield_unit')}><option value="">Escolha…</option>{YIELD_UNITS.map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></div></div>
      <div className="grid sm:grid-cols-2 gap-3"><div className="grid gap-1.5"><Label htmlFor="p-price">Preço de venda (R$)</Label><Input id="p-price" inputMode="decimal" value={form.selling_price} onChange={set('selling_price')}/></div>
      <div className="grid gap-1.5"><Label htmlFor="p-time">Tempo de preparo (min)</Label><Input id="p-time" inputMode="numeric" value={form.prep_time_minutes} onChange={set('prep_time_minutes')}/></div></div>
      <div className="grid gap-1.5"><Label htmlFor="p-notes">Observações</Label><Textarea id="p-notes" value={form.notes} onChange={set('notes')} maxLength={2000}/></div>
    </fieldset>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <DialogFooter><Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancelar</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button></DialogFooter></form>
  </DialogContent></Dialog>;
}