import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Pencil, Plus, Power, Search, Truck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from './empty-state';

type Supplier = { id: string; name: string; contact_name: string | null; phone: string | null; email: string | null; notes: string | null; is_active: boolean; created_at: string };
type Form = { name: string; contact_name: string; phone: string; email: string; notes: string };
const blank: Form = { name: '', contact_name: '', phone: '', email: '', notes: '' };
const KEY = ['suppliers'];

function friendlyError(e: unknown): string {
  const err = e as { code?: string; message?: string };
  if (err?.code === '23505') return 'Já existe um fornecedor com esse nome.';
  if (err?.code === '23514') return 'Algum campo está fora do formato permitido (verifique e-mail e tamanhos).';
  if (err?.code === '42501' || err?.code === 'PGRST301') return 'Sua conta não tem permissão para esta ação.';
  return 'Não foi possível salvar. Tente novamente.';
}
const opt = (v: string) => (v.trim() ? v.trim() : null);

export function SuppliersPanel() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'todos' | 'ativos' | 'inativos'>('ativos');
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Form>(blank);
  const [formError, setFormError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from('suppliers').select('id,name,contact_name,phone,email,notes,is_active,created_at').order('name');
      if (error) throw error;
      return data as Supplier[];
    },
  });

  const list = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return (data ?? []).filter(s => (status === 'todos' || (status === 'ativos') === s.is_active) &&
      (!q || [s.name, s.contact_name, s.phone, s.email].some(v => v?.toLocaleLowerCase('pt-BR').includes(q))));
  }, [data, search, status]);

  const save = useMutation({
    mutationFn: async (f: Form) => {
      const payload = { name: f.name.trim(), contact_name: opt(f.contact_name), phone: opt(f.phone), email: opt(f.email)?.toLowerCase() ?? null, notes: opt(f.notes) };
      const { error } = editing
        ? await supabase.from('suppliers').update(payload).eq('id', editing.id).select('id').single()
        : await supabase.from('suppliers').insert(payload).select('id').single();
      if (error) throw error;
    },
    onSuccess: () => { toast.success(editing ? 'Fornecedor atualizado.' : 'Fornecedor cadastrado.'); setOpen(false); qc.invalidateQueries({ queryKey: KEY }); },
    onError: e => setFormError(friendlyError(e)),
  });

  const toggle = useMutation({
    mutationFn: async (s: Supplier) => {
      const { error } = await supabase.from('suppliers').update({ is_active: !s.is_active }).eq('id', s.id).select('id').single();
      if (error) throw error;
      return !s.is_active;
    },
    onSuccess: active => { toast.success(active ? 'Fornecedor reativado.' : 'Fornecedor desativado. O histórico de compras foi mantido.'); qc.invalidateQueries({ queryKey: KEY }); },
    onError: e => toast.error(friendlyError(e)),
  });

  const openForm = (s: Supplier | null) => {
    setEditing(s); setFormError('');
    setForm(s ? { name: s.name, contact_name: s.contact_name ?? '', phone: s.phone ?? '', email: s.email ?? '', notes: s.notes ?? '' } : blank);
    setOpen(true);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return setFormError('Informe o nome do fornecedor.');
    if (form.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email.trim())) return setFormError('E-mail inválido.');
    const dup = (data ?? []).some(s => s.id !== editing?.id && s.name.trim().toLocaleLowerCase('pt-BR') === form.name.trim().toLocaleLowerCase('pt-BR'));
    if (dup) return setFormError('Já existe um fornecedor com esse nome.');
    setFormError(''); save.mutate(form);
  };
  const set = (k: keyof Form) => (e: { target: { value: string } }) => setForm(f => ({ ...f, [k]: e.target.value }));
  const total = data?.length ?? 0;
  const active = data?.filter(s => s.is_active).length ?? 0;

  return <section className="module-panel">
    <div className="module-toolbar flex-wrap gap-3">
      <h2>Fornecedores</h2>
      <div className="flex flex-wrap gap-2">
        <div className="relative"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={15}/><Input aria-label="Buscar fornecedor" placeholder="Buscar por nome, contato…" className="pl-8 w-56" value={search} onChange={e => setSearch(e.target.value)}/></div>
        <select aria-label="Filtrar situação" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={status} onChange={e => setStatus(e.target.value as typeof status)}>
          <option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option>
        </select>
        <Button onClick={() => openForm(null)}><Plus/>Novo fornecedor</Button>
      </div>
    </div>
    {isLoading ? <div className="p-8 text-sm text-muted-foreground">Carregando fornecedores…</div>
      : error ? <div className="p-8 text-sm text-destructive">Não foi possível carregar os fornecedores. {friendlyError(error)}</div>
      : list.length === 0 ? <EmptyState icon={Truck} title={total === 0 ? 'Nenhum fornecedor cadastrado' : 'Nenhum fornecedor encontrado'} description={total === 0 ? 'Cadastre seu primeiro fornecedor pelo botão "Novo fornecedor".' : 'Ajuste a busca ou o filtro de situação.'}/>
      : <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-muted-foreground border-b border-border"><th className="p-3">Nome</th><th className="p-3">Contato</th><th className="p-3">Telefone</th><th className="p-3">E-mail</th><th className="p-3">Situação</th><th className="p-3 text-right">Ações</th></tr></thead>
          <tbody>{list.map(s => <tr key={s.id} className="border-b border-border last:border-0">
            <td className="p-3 font-medium">{s.name}</td><td className="p-3">{s.contact_name ?? '—'}</td><td className="p-3">{s.phone ?? '—'}</td><td className="p-3">{s.email ?? '—'}</td>
            <td className="p-3"><Badge variant={s.is_active ? 'default' : 'secondary'}>{s.is_active ? 'Ativo' : 'Inativo'}</Badge></td>
            <td className="p-3"><div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" aria-label={`Editar ${s.name}`} onClick={() => openForm(s)}><Pencil/>Editar</Button>
              <Button size="sm" variant="ghost" aria-label={`${s.is_active ? 'Desativar' : 'Reativar'} ${s.name}`} disabled={toggle.isPending} onClick={() => toggle.mutate(s)}><Power/>{s.is_active ? 'Desativar' : 'Reativar'}</Button>
            </div></td></tr>)}</tbody></table></div>}
    <div className="panel-footer">{total === 0 ? 'Nenhum fornecedor cadastrado' : `${active} ativo(s) · ${total - active} inativo(s)`}</div>

    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>{editing ? 'Editar fornecedor' : 'Novo fornecedor'}</DialogTitle><DialogDescription>Fornecedores não são apagados; desative quando não usar mais.</DialogDescription></DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-3">
          <div className="grid gap-1.5"><Label htmlFor="s-name">Nome *</Label><Input id="s-name" maxLength={150} value={form.name} onChange={set('name')} required/></div>
          <div className="grid gap-1.5"><Label htmlFor="s-contact">Pessoa de contato</Label><Input id="s-contact" maxLength={150} value={form.contact_name} onChange={set('contact_name')}/></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="s-phone">Telefone</Label><Input id="s-phone" maxLength={40} value={form.phone} onChange={set('phone')}/></div>
            <div className="grid gap-1.5"><Label htmlFor="s-email">E-mail</Label><Input id="s-email" type="email" maxLength={255} value={form.email} onChange={set('email')}/></div>
          </div>
          <div className="grid gap-1.5"><Label htmlFor="s-notes">Observações</Label><Textarea id="s-notes" maxLength={2000} value={form.notes} onChange={set('notes')}/></div>
          {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
          <DialogFooter><Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando…' : 'Salvar'}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </section>;
}
