import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CakeSlice, Eye, RotateCw, Search, TriangleAlert } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { EmptyState } from './empty-state';

export const PRODUCT_CATEGORIES = [
  ['bolos', 'Bolos'], ['tortas', 'Tortas'], ['doces_tradicionais', 'Doces tradicionais'],
  ['sobremesas', 'Sobremesas'], ['salgados', 'Salgados'], ['outros', 'Outros'],
] as const;
export const YIELD_UNITS = [
  ['unidade', 'unidade'], ['fatia', 'fatia'], ['cento', 'cento'], ['kg', 'kg'], ['porcao', 'porção'],
] as const;
export const catLabel = (c: string) => PRODUCT_CATEGORIES.find(([v]) => v === c)?.[1] ?? c;
export const yieldUnitLabel = (u: string) => YIELD_UNITS.find(([v]) => v === u)?.[1] ?? u;

type Product = {
  id: string; name: string; category: string; yield_quantity: number; yield_unit: string;
  selling_price: number | null; prep_time_minutes: number | null; notes: string | null;
  is_active: boolean; created_at: string; updated_at: string;
};

const KEY = ['products'];
const num = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v);
const dateBR = (iso: string) => new Intl.DateTimeFormat('pt-BR').format(new Date(iso));
const durationBR = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

function Row({ label, value }: { label: string; value: string }) {
  return <div className="setting-row"><span>{label}</span><strong>{value}</strong></div>;
}

export function ProductsPanel() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'todos' | 'ativos' | 'inativos'>('ativos');
  const [viewing, setViewing] = useState<Product | null>(null);

  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('products')
        .select('id,name,category,yield_quantity,yield_unit,selling_price,prep_time_minutes,notes,is_active,created_at,updated_at')
        .order('name');
      if (error) throw error;
      return data as Product[];
    },
  });

  const recipeCount = useQuery({
    queryKey: ['products-recipe-counts', viewing?.id],
    enabled: !!viewing,
    queryFn: async () => {
      const { count, error } = await supabase.from('recipe_items').select('id', { count: 'exact', head: true }).eq('product_id', viewing!.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const list = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR');
    return (data ?? []).filter(
      p => (status === 'todos' || (status === 'ativos') === p.is_active) &&
        (!q || p.name.toLocaleLowerCase('pt-BR').includes(q) || catLabel(p.category).toLocaleLowerCase('pt-BR').includes(q)),
    );
  }, [data, search, status]);

  const total = data?.length ?? 0;
  const active = data?.filter(p => p.is_active).length ?? 0;

  return <section className="module-panel mt-6">
    <div className="module-toolbar flex-wrap gap-3">
      <h2>Produtos</h2>
      <div className="flex flex-wrap gap-2">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" size={15} />
          <Input aria-label="Buscar produto" placeholder="Buscar por nome ou categoria…" className="pl-8 w-60"
            value={search} onChange={e => setSearch(e.target.value)} />
        </div>
        <select aria-label="Filtrar situação dos produtos" className="h-9 rounded-md border border-input bg-background px-2 text-sm"
          value={status} onChange={e => setStatus(e.target.value as typeof status)}>
          <option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option>
        </select>
      </div>
    </div>

    {isLoading ? <div className="p-3" aria-busy="true" aria-label="Carregando produtos">
        {[0, 1, 2].map(r => <div key={r} className="flex gap-4 border-b border-border last:border-0 py-3">
          {[34, 20, 22, 20, 14, 10].map((w, c) => <div key={c} className="h-4 animate-pulse rounded bg-muted" style={{ width: `${w}%` }} />)}
        </div>)}
      </div>
      : error ? <div className="grid place-items-center gap-3 p-10 text-center" role="alert">
          <div className="empty-icon"><TriangleAlert size={25} strokeWidth={1.5} /></div>
          <h3 className="font-medium">Não foi possível carregar os produtos</h3>
          <p className="max-w-md text-sm text-muted-foreground">A lista não foi carregada. Verifique sua conexão e tente novamente — nenhum dado foi perdido, os registros continuam guardados no banco.</p>
          <Button variant="outline" disabled={isFetching} onClick={() => refetch()}><RotateCw />{isFetching ? 'Carregando…' : 'Tentar novamente'}</Button>
        </div>
        : list.length === 0
          ? <EmptyState icon={CakeSlice} title={total === 0 ? 'Nenhum produto cadastrado' : 'Nenhum produto encontrado'}
            description={total === 0
              ? 'O catálogo aparecerá aqui após o cadastro dos produtos na próxima etapa.'
              : 'Ajuste a busca ou o filtro de situação.'} />
          : <div className="overflow-x-auto"><table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-muted-foreground border-b border-border">
              <th className="p-3">Nome</th><th className="p-3">Categoria</th><th className="p-3">Rendimento</th>
              <th className="p-3">Preço de venda</th><th className="p-3">Situação</th><th className="p-3 text-right">Ações</th>
            </tr></thead>
            <tbody>{list.map(p => <tr key={p.id} className="border-b border-border last:border-0">
              <td className="p-3 font-medium">{p.name}</td>
              <td className="p-3">{catLabel(p.category)}</td>
              <td className="p-3">{num.format(Number(p.yield_quantity))} {yieldUnitLabel(p.yield_unit)}</td>
              <td className="p-3">{p.selling_price != null ? brl(Number(p.selling_price)) : '—'}</td>
              <td className="p-3"><Badge variant={p.is_active ? 'default' : 'secondary'}>{p.is_active ? 'Ativo' : 'Inativo'}</Badge></td>
              <td className="p-3"><div className="flex justify-end">
                <Button size="sm" variant="ghost" aria-label={`Ver detalhes de ${p.name}`} onClick={() => setViewing(p)}><Eye />Ver</Button>
              </div></td>
            </tr>)}</tbody>
          </table></div>}

    <div className="panel-footer">{total === 0 ? 'Nenhum produto cadastrado' : `${active} ativo(s) · ${total - active} inativo(s) · Cadastro e edição chegam na próxima etapa`}</div>

    <Dialog open={!!viewing} onOpenChange={o => { if (!o) setViewing(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{viewing?.name}</DialogTitle>
          <DialogDescription>Detalhes do produto — somente consulta nesta etapa.</DialogDescription>
        </DialogHeader>
        {viewing && <div className="grid gap-2">
          <Row label="Categoria" value={catLabel(viewing.category)} />
          <Row label="Rendimento" value={`${num.format(Number(viewing.yield_quantity))} ${yieldUnitLabel(viewing.yield_unit)}`} />
          <Row label="Preço de venda" value={viewing.selling_price != null ? brl(Number(viewing.selling_price)) : 'Não definido'} />
          <Row label="Tempo de preparo" value={viewing.prep_time_minutes != null ? durationBR(viewing.prep_time_minutes) : 'Não definido'} />
          <Row label="Ficha técnica" value={recipeCount.isLoading ? 'Carregando…' : recipeCount.isError ? 'Indisponível agora — tente reabrir esta janela.' : recipeCount.data === 0 ? 'Ainda não montada' : `${recipeCount.data} ingrediente(s)`} />
          <Row label="Situação" value={viewing.is_active ? 'Ativo' : 'Inativo'} />
          <Row label="Observações" value={viewing.notes?.trim() || '—'} />
          <Row label="Cadastrado em" value={dateBR(viewing.created_at)} />
          <Row label="Última atualização" value={dateBR(viewing.updated_at)} />
          <p className="text-xs text-muted-foreground">O cadastro/edição de produtos e a montagem da ficha técnica serão habilitados na próxima etapa, com sua autorização.</p>
        </div>}
      </DialogContent>
    </Dialog>
  </section>;
}
