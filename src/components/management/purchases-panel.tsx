import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from './empty-state';

const UNITS = ['g', 'kg', 'ml', 'litro', 'unidade'] as const;
const DIM: Record<string, string> = { g: 'massa', kg: 'massa', ml: 'volume', litro: 'volume', unidade: 'unidade' };
const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dateBR = (d: string | null) => (d ? d.split('-').reverse().join('/') : '—');
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const num = (v: string) => Number(v.replace(',', '.'));

type Opt = { id: string; name: string; stock_unit?: string };
type Item = { ingredient_id: string; quantity: string; unit: string; total_price: string; lot_code: string; expiry_date: string };
type PurchaseRow = { id: string; purchase_date: string; invoice_reference: string | null; notes: string | null; suppliers: { name: string } | null;
  purchase_items: { id: string; quantity: number; unit: string; total_price: number; lot_code: string | null; expiry_date: string | null; quantity_in_stock_unit: number | null; ingredients: { name: string; stock_unit: string } | null }[] };
const blankItem: Item = { ingredient_id: '', quantity: '', unit: '', total_price: '', lot_code: '', expiry_date: '' };

function friendlyError(e: unknown) {
  const err = e as { code?: string; message?: string };
  if (err?.code === '42501' || err?.code === 'PGRST301') return 'Sua conta não tem permissão para esta ação.';
  if ((err?.code === '23514' || err?.code === '23505' || err?.code === 'P0001') && err.message) return err.message;
  return 'Não foi possível salvar a compra. Nada foi gravado. Tente novamente.';
}

export function PurchasesPanel() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PurchaseRow | null>(null);
  const [head, setHead] = useState({ supplier_id: '', purchase_date: today(), invoice_reference: '', notes: '' });
  const [items, setItems] = useState<Item[]>([{ ...blankItem }]);
  const [formError, setFormError] = useState('');

  const purchases = useQuery({ queryKey: ['purchases'], queryFn: async () => {
    const { data, error } = await supabase.from('purchases')
      .select('id,purchase_date,invoice_reference,notes,suppliers(name),purchase_items(id,quantity,unit,total_price,lot_code,expiry_date,quantity_in_stock_unit,ingredients(name,stock_unit))')
      .order('purchase_date', { ascending: false }).order('created_at', { ascending: false });
    if (error) throw error; return data as unknown as PurchaseRow[];
  } });
  const suppliers = useQuery({ queryKey: ['suppliers', 'active-opts'], queryFn: async () => {
    const { data, error } = await supabase.from('suppliers').select('id,name').eq('is_active', true).order('name');
    if (error) throw error; return data as Opt[];
  } });
  const ingredients = useQuery({ queryKey: ['ingredients', 'active-opts'], queryFn: async () => {
    const { data, error } = await supabase.from('ingredients').select('id,name,stock_unit').eq('is_active', true).order('name');
    if (error) throw error; return data as Opt[];
  } });

  const total = useMemo(() => items.reduce((s, i) => s + (num(i.total_price) > 0 ? num(i.total_price) : 0), 0), [items]);
  const ingById = (id: string) => ingredients.data?.find(i => i.id === id);
  const canStart = (suppliers.data?.length ?? 0) > 0 && (ingredients.data?.length ?? 0) > 0;

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('register_purchase', {
        _supplier_id: head.supplier_id, _purchase_date: head.purchase_date, _invoice_reference: head.invoice_reference, _notes: head.notes,
        _items: items.map(i => ({ ingredient_id: i.ingredient_id, quantity: num(i.quantity), unit: i.unit, total_price: Math.round(num(i.total_price) * 100) / 100, lot_code: i.lot_code, expiry_date: i.expiry_date })),
      });
      if (error) throw error;
    },
    onSuccess: () => { toast.success('Compra registrada. Os lotes entraram no estoque.'); setOpen(false); qc.invalidateQueries({ queryKey: ['purchases'] }); qc.invalidateQueries({ queryKey: ['ingredients'] }); },
    onError: e => setFormError(friendlyError(e)),
  });

  const openForm = () => { setHead({ supplier_id: '', purchase_date: today(), invoice_reference: '', notes: '' }); setItems([{ ...blankItem }]); setFormError(''); setOpen(true); };
  const setItem = (idx: number, k: keyof Item, v: string) => setItems(list => list.map((it, i) => {
    if (i !== idx) return it;
    const next = { ...it, [k]: v };
    if (k === 'ingredient_id') next.unit = ingById(v)?.stock_unit ?? '';
    return next;
  }));

  const validate = (): string => {
    if (!head.supplier_id) return 'Selecione o fornecedor.';
    if (!head.purchase_date) return 'Informe a data da compra.';
    if (head.purchase_date > today()) return 'A data da compra não pode ser no futuro.';
    const seen = new Set<string>();
    for (const [n, i] of items.entries()) {
      const label = `Item ${n + 1}`;
      const ing = ingById(i.ingredient_id);
      if (!ing) return `${label}: selecione o ingrediente.`;
      const q = num(i.quantity), p = num(i.total_price);
      if (!i.quantity.trim() || !Number.isFinite(q) || q <= 0) return `${label}: a quantidade deve ser maior que zero.`;
      if (!i.total_price.trim() || !Number.isFinite(p) || p < 0) return `${label}: informe um valor válido (não negativo).`;
      if (DIM[i.unit] !== DIM[ing.stock_unit ?? '']) return `${label}: a unidade ${i.unit} não é compatível com ${ing.stock_unit}, unidade de estoque de ${ing.name}.`;
      if (i.expiry_date && i.expiry_date < head.purchase_date) return `${label}: a validade não pode ser anterior à data da compra.`;
      const key = `${i.ingredient_id}|${i.lot_code.trim().toLocaleLowerCase('pt-BR')}`;
      if (seen.has(key)) return `${label}: ${ing.name} já aparece nesta compra com o mesmo lote.`;
      seen.add(key);
    }
    return '';
  };
  const submit = (e: FormEvent) => { e.preventDefault(); const m = validate(); if (m) return setFormError(m); setFormError(''); save.mutate(); };

  const list = purchases.data ?? [];
  const sum = (p: PurchaseRow) => p.purchase_items.reduce((s, i) => s + Number(i.total_price), 0);

  return <section className="module-panel">
    <div className="module-toolbar flex-wrap gap-3">
      <h2>Compras e entrada de lotes</h2>
      <Button onClick={openForm} disabled={!canStart}><Plus/>Nova compra</Button>
    </div>
    {!suppliers.isLoading && !ingredients.isLoading && !canStart &&
      <p className="px-5 pt-3 text-sm text-muted-foreground">Para registrar uma compra, é preciso ter pelo menos um fornecedor ativo e um ingrediente ativo. No momento: {suppliers.data?.length ?? 0} fornecedor(es) ativo(s) e {ingredients.data?.length ?? 0} ingrediente(s) ativo(s).</p>}
    {purchases.isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando compras…</div>
      : purchases.error ? <div className="p-8 text-sm text-destructive">Não foi possível carregar as compras. {friendlyError(purchases.error)}</div>
      : list.length === 0 ? <EmptyState icon={ShoppingCart} title="Nenhuma compra registrada" description='Registre a primeira compra pelo botão "Nova compra". Cada item vira um lote no estoque.'/>
      : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground border-b border-border"><th className="p-3">Data</th><th className="p-3">Fornecedor</th><th className="p-3">Nota</th><th className="p-3">Itens</th><th className="p-3 text-right">Total</th><th className="p-3 text-right">Ações</th></tr></thead>
          <tbody>{list.map(p => <tr key={p.id} className="border-b border-border last:border-0">
            <td className="p-3">{dateBR(p.purchase_date)}</td><td className="p-3 font-medium">{p.suppliers?.name ?? '—'}</td><td className="p-3">{p.invoice_reference ?? '—'}</td>
            <td className="p-3">{p.purchase_items.length}</td><td className="p-3 text-right">{brl(sum(p))}</td>
            <td className="p-3"><div className="flex justify-end"><Button size="sm" variant="ghost" onClick={() => setView(p)} aria-label="Ver compra"><Eye/>Ver</Button></div></td>
          </tr>)}</tbody></table></div>}
    <div className="panel-footer">{list.length === 0 ? 'Nenhuma compra registrada' : `${list.length} compra(s) · compras registradas ficam somente para consulta`}</div>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Nova compra</DialogTitle><DialogDescription>Depois de confirmada, a compra não pode ser editada nem excluída. Confira antes de salvar.</DialogDescription></DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="p-sup">Fornecedor *</Label>
              <select id="p-sup" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={head.supplier_id} onChange={e => setHead(h => ({ ...h, supplier_id: e.target.value }))}>
                <option value="">Selecione…</option>{suppliers.data?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select></div>
            <div className="grid gap-1.5"><Label htmlFor="p-date">Data da compra *</Label><Input id="p-date" type="date" max={today()} value={head.purchase_date} onChange={e => setHead(h => ({ ...h, purchase_date: e.target.value }))}/></div>
            <div className="grid gap-1.5"><Label htmlFor="p-inv">Nº da nota / referência</Label><Input id="p-inv" maxLength={100} value={head.invoice_reference} onChange={e => setHead(h => ({ ...h, invoice_reference: e.target.value }))}/></div>
            <div className="grid gap-1.5"><Label htmlFor="p-notes">Observações</Label><Textarea id="p-notes" rows={1} maxLength={2000} value={head.notes} onChange={e => setHead(h => ({ ...h, notes: e.target.value }))}/></div>
          </div>
          <div className="grid gap-3">
            {items.map((it, idx) => { const ing = ingById(it.ingredient_id); const q = num(it.quantity), p = num(it.total_price);
              return <fieldset key={idx} className="rounded-lg border border-border p-3 grid gap-3">
                <div className="flex items-center justify-between"><legend className="text-sm font-medium">Item {idx + 1}</legend>
                  {items.length > 1 && <Button type="button" size="sm" variant="ghost" aria-label={`Remover item ${idx + 1}`} onClick={() => setItems(l => l.filter((_, i) => i !== idx))}><Trash2/>Remover</Button>}</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="grid gap-1.5 col-span-2"><Label htmlFor={`i-ing-${idx}`}>Ingrediente *</Label>
                    <select id={`i-ing-${idx}`} className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={it.ingredient_id} onChange={e => setItem(idx, 'ingredient_id', e.target.value)}>
                      <option value="">Selecione…</option>{ingredients.data?.map(i => <option key={i.id} value={i.id}>{i.name} ({i.stock_unit})</option>)}
                    </select></div>
                  <div className="grid gap-1.5"><Label htmlFor={`i-q-${idx}`}>Quantidade *</Label><Input id={`i-q-${idx}`} inputMode="decimal" value={it.quantity} onChange={e => setItem(idx, 'quantity', e.target.value)}/></div>
                  <div className="grid gap-1.5"><Label htmlFor={`i-u-${idx}`}>Unidade *</Label>
                    <select id={`i-u-${idx}`} className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={it.unit} disabled={!ing} onChange={e => setItem(idx, 'unit', e.target.value)}>
                      {UNITS.filter(u => !ing || DIM[u] === DIM[ing.stock_unit ?? '']).map(u => <option key={u} value={u}>{u}</option>)}
                    </select></div>
                  <div className="grid gap-1.5"><Label htmlFor={`i-p-${idx}`}>Valor do item (R$) *</Label><Input id={`i-p-${idx}`} inputMode="decimal" value={it.total_price} onChange={e => setItem(idx, 'total_price', e.target.value)}/></div>
                  <div className="grid gap-1.5"><Label>Preço unitário</Label><p className="h-9 flex items-center text-sm text-muted-foreground">{q > 0 && p >= 0 && it.total_price.trim() ? `${brl(p / q)} / ${it.unit}` : '—'}</p></div>
                  <div className="grid gap-1.5"><Label htmlFor={`i-l-${idx}`}>Lote</Label><Input id={`i-l-${idx}`} maxLength={100} value={it.lot_code} onChange={e => setItem(idx, 'lot_code', e.target.value)}/></div>
                  <div className="grid gap-1.5"><Label htmlFor={`i-e-${idx}`}>Validade</Label><Input id={`i-e-${idx}`} type="date" min={head.purchase_date} value={it.expiry_date} onChange={e => setItem(idx, 'expiry_date', e.target.value)}/></div>
                </div>
              </fieldset>; })}
            <Button type="button" variant="outline" onClick={() => setItems(l => [...l, { ...blankItem }])}><Plus/>Adicionar ingrediente</Button>
          </div>
          <div className="flex justify-between text-sm font-medium border-t border-border pt-3"><span>Total da compra</span><span>{brl(total)}</span></div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Confirmar compra'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>

    <Dialog open={!!view} onOpenChange={o => !o && setView(null)}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Compra de {dateBR(view?.purchase_date ?? null)}</DialogTitle><DialogDescription>{view?.suppliers?.name}{view?.invoice_reference ? ` · Nota ${view.invoice_reference}` : ''} · somente consulta</DialogDescription></DialogHeader>
        {view && <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground border-b border-border"><th className="p-2">Ingrediente</th><th className="p-2">Qtd.</th><th className="p-2">No estoque</th><th className="p-2">Lote</th><th className="p-2">Validade</th><th className="p-2 text-right">Unitário</th><th className="p-2 text-right">Valor</th></tr></thead>
          <tbody>{view.purchase_items.map(i => <tr key={i.id} className="border-b border-border last:border-0">
            <td className="p-2">{i.ingredients?.name}</td><td className="p-2">{Number(i.quantity).toLocaleString('pt-BR')} {i.unit}</td>
            <td className="p-2">{Number(i.quantity_in_stock_unit).toLocaleString('pt-BR')} {i.ingredients?.stock_unit}</td>
            <td className="p-2">{i.lot_code ?? '—'}</td><td className="p-2">{dateBR(i.expiry_date)}</td>
            <td className="p-2 text-right">{brl(Number(i.total_price) / Number(i.quantity))}/{i.unit}</td><td className="p-2 text-right">{brl(Number(i.total_price))}</td>
          </tr>)}</tbody></table>
          <div className="flex justify-between text-sm font-medium border-t border-border pt-3 mt-2"><span>Total</span><span>{brl(sum(view))}</span></div>
          {view.notes && <p className="text-sm text-muted-foreground mt-2">{view.notes}</p>}</div>}
      </DialogContent>
    </Dialog>
  </section>;
}
