import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, Search, Wheat } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from './empty-state';

export const CATEGORIES = [
  ['chocolates', 'Chocolates'], ['farinhas', 'Farinhas'], ['acucares', 'Açúcares'], ['laticinios', 'Laticínios'],
  ['ovos', 'Ovos'], ['recheios', 'Recheios'], ['embalagens', 'Embalagens'], ['outros', 'Outros'],
] as const;
export const UNITS = [['g', 'g'], ['kg', 'kg'], ['ml', 'ml'], ['litro', 'litro'], ['unidade', 'unidade']] as const;
const catLabel = (c: string) => CATEGORIES.find(([v]) => v === c)?.[1] ?? c;

type Ingredient = { id: string; name: string; category: string; stock_unit: string; minimum_stock: number; notes: string | null; is_active: boolean };
type Form = { name: string; category: string; stock_unit: string; minimum_stock: string; notes: string };
const blank: Form = { name: '', category: '', stock_unit: '', minimum_stock: '0', notes: '' };
const KEY = ['ingredients'];
const fmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });

function friendlyError(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === '23505') return 'Já existe um ingrediente com esse nome.';
  if (err?.code === '23514') return err.message?.includes('unidade de estoque') ? 'A unidade não pode mudar porque este ingrediente já tem compras.' : 'Algum campo está fora do permitido (categoria, unidade, estoque mínimo ou tamanho).';
  if (err?.code === '42501' || err?.code === 'PGRST301') return 'Sua conta não tem permissão para esta ação.';
  return 'Não foi possível salvar. Tente novamente.';
}
const parseNum = (v: string) => Number(v.trim().replace(/\./g, '').replace(',', '.'));

export function IngredientsPanel() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'todos' | 'ativos' | 'inativos'>('ativos');
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('ingredients').select('id,name,category,stock_unit,minimum_stock,notes,is_active').order('name');
      if (error) throw error;
      return data as Ingredient[];
    },
  });

  const purchases = useQuery({
    queryKey: ['ingredient-has-purchases', editing?.id],
    enabled: open && !!editing,
    queryFn: async () => {
      const { count, error } = await supabase.from('purchase_items').select('id', { count: 'exact', head: true }).eq('ingredient_id', editing!.id);
      if (error) throw error;
      return (count ?? 0) > 0;
    },
  });
  const unitLocked = !!editing && purchases.data !== false;

  const list = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return (data ?? []).filter(i => (status === 'todos' || (status === 'ativos') === i.is_active) && (!q || i.name.toLocaleLowerCase('pt-BR').includes(q)));
  }, [data, search, status]);

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const payload: { name: string; category: string; minimum_stock: number; notes: string | null; stock_unit?: string } = { name: f.name.trim(), category: f.category, minimum_stock: parseNum(f.minimum_stock), notes: f.notes.trim() || null };
      if (!editing || !unitLocked) payload.stock_unit = f.stock_unit;
      const { error } = editing
        ? await supabase.from('ingredients').update(payload).eq('id', editing.id).select('id').single()
        : await supabase.from('ingredients').insert({ ...payload, stock_unit: f.stock_unit }).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => { toast.success(editing ? 'Ingrediente atualizado.' : 'Ingrediente cadastrado.'); setOpen(false); qc.invalidateQueries({ queryKey: KEY }); },
    onError: e => setFormError(friendlyError(e)),
  });

  const toggle = useMutation({
    mutationFn: async (i: Ingredient) => {
      const { error } = await supabase.from('ingredients').update({ is_active: !i.is_active }).eq('id', i.id).select('id').single();
      if (error) throw error;
      return !i.is_active;
    },
    onSuccess: a => { toast.success(a ? 'Ingrediente reativado.' : 'Ingrediente desativado. O histórico foi mantido.'); qc.invalidateQueries({ queryKey: KEY }); },
    onError: e => toast.error(friendlyError(e)),
  });

  const openForm = (i: Ingredient | null) => {
    setEditing(i); setFormError('');
    setForm(i ? { name: i.name, category: i.category, stock_unit: i.stock_unit, minimum_stock: String(i.minimum_stock).replace('.', ','), notes: i.notes ?? '' } : blank);
    setOpen(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setFormError('Informe o nome do ingrediente.');
    if (form.name.trim().length > 150) return setFormError('O nome pode ter no máximo 150 caracteres.');
    if (!CATEGORIES.some(([v]) => v === form.category)) return setFormError('Escolha uma categoria.');
    if (!UNITS.some(([v]) => v === form.stock_unit)) return setFormError('Escolha a unidade de estoque.');
    const n = parseNum(form.minimum_stock);
    if (form.minimum_stock.trim() === '' || !Number.isFinite(n)) return setFormError('Estoque mínimo deve ser um número (ex.: 2,5).');
    if (n < 0) return setFormError('O estoque mínimo não pode ser negativo.');
    const dup = (data ?? []).some(i => i.id !== editing?.id && i.name.trim().toLocaleLowerCase('pt-BR') === form.name.trim().toLocaleLowerCase('pt-BR'));
    if (dup) return setFormError('Já existe um ingrediente com esse nome.');
    if (editing && unitLocked && form.stock_unit !== editing.stock_unit) return setFormError('A unidade não pode mudar porque este ingrediente já tem compras.');
    setFormError(''); save.mutate(form);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));
  const total = data?.length ?? 0;
  const active = data?.filter(i => i.is_active).length ?? 0;
  const selectCls = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm disabled:opacity-60';

  return <section className="module-panel mt-6">
    <div className="module-toolbar flex-wrap gap-3">
      <h2>Ingredientes</h2>
      <div className="flex flex-wrap gap-2">
        <div className="relative"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={15}/><Input aria-label="Buscar ingrediente" placeholder="Buscar por nome…" className="pl-8 w-56" value={search} onChange={e => setSearch(e.target.value)}/></div>
        <select aria-label="Filtrar situação dos ingredientes" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
          <option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option>
        </select>
        <Button onClick={() => openForm(null)}><Plus/>Novo ingrediente</Button>
      </div>
    </div>
    {isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando ingredientes…</div>
      : error ? <div className="p-8 text-sm text-destructive">Não foi possível carregar os ingredientes. {friendlyError(error)}</div>
      : list.length === 0 ? <EmptyState icon={Wheat} title={total === 0 ? 'Nenhum ingrediente cadastrado' : 'Nenhum ingrediente encontrado'} description={total === 0 ? 'Cadastre seu primeiro ingrediente pelo botão "Novo ingrediente".' : 'Ajuste a busca ou o filtro de situação.'}/>
      : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground border-b border-border"><th className="p-3">Nome</th><th className="p-3">Categoria</th><th className="p-3">Unidade</th><th className="p-3">Estoque mínimo</th><th className="p-3">Situação</th><th className="p-3 text-right">Ações</th></tr></thead>
          <tbody>{list.map(i => <tr key={i.id} className="border-b border-border last:border-0">
            <td className="p-3 font-medium">{i.name}</td><td className="p-3">{catLabel(i.category)}</td><td className="p-3">{i.stock_unit}</td><td className="p-3">{fmt.format(Number(i.minimum_stock))} {i.stock_unit}</td>
            <td className="p-3"><Badge variant={i.is_active ? 'default' : 'secondary'}>{i.is_active ? 'Ativo' : 'Inativo'}</Badge></td>
            <td className="p-3"><div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" aria-label={`Editar ${i.name}`} onClick={() => openForm(i)}><Pencil/>Editar</Button>
              <Button size="sm" variant="ghost" aria-label={`${i.is_active ? 'Desativar' : 'Reativar'} ${i.name}`} disabled={toggle.isPending} onClick={() => toggle.mutate(i)}><Power/>{i.is_active ? 'Desativar' : 'Reativar'}</Button>
            </div></td></tr>)}</tbody></table></div>}
    <div className="panel-footer">{total === 0 ? 'Nenhum ingrediente cadastrado' : `${active} ativo(s) · ${total - active} inativo(s)`}</div>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>{editing ? 'Editar ingrediente' : 'Novo ingrediente'}</DialogTitle><DialogDescription>Ingredientes não são apagados; desative quando não usar mais.</DialogDescription></DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5"><Label htmlFor="i-name">Nome *</Label><Input id="i-name" maxLength={150} value={form.name} onChange={set('name')}/></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="i-cat">Categoria *</Label><select id="i-cat" className={selectCls} value={form.category} onChange={set('category')}><option value="">Escolha…</option>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
            <div className="grid gap-1.5"><Label htmlFor="i-unit">Unidade de estoque *</Label><select id="i-unit" className={selectCls} value={form.stock_unit} onChange={set('stock_unit')} disabled={unitLocked}><option value="">Escolha…</option>{UNITS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              {editing && <span className="text-xs text-muted-foreground">{purchases.isLoading ? 'Verificando compras…' : purchases.isError ? 'Não foi possível verificar compras; unidade bloqueada.' : purchases.data ? 'Bloqueada: já existem compras deste ingrediente.' : 'Pode ser alterada (ainda sem compras).'}</span>}</div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="i-min">Estoque mínimo *</Label><Input id="i-min" inputMode="decimal" value={form.minimum_stock} onChange={set('minimum_stock')}/></div>
          <div className="grid gap-1.5"><Label htmlFor="i-notes">Observações</Label><Textarea id="i-notes" maxLength={2000} value={form.notes} onChange={set('notes')}/></div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={save.isPending || (!!editing && purchases.isLoading)}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}
