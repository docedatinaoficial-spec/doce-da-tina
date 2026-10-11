import { LayoutDashboard, CakeSlice, Wheat, Boxes, ChefHat, ShoppingBag, ReceiptText, Wallet, ChartNoAxesCombined, Settings } from 'lucide-react';
export const navigation = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, description: 'Uma visão geral do seu negócio, com carinho em cada detalhe.' },
  { to: '/produtos', label: 'Produtos e receitas', icon: CakeSlice, description: 'Os sabores e as receitas que fazem a sua confeitaria.' },
  { to: '/ingredientes', label: 'Ingredientes e fornecedores', icon: Wheat, description: 'Tudo o que entra nas suas receitas, em um só lugar.' },
  { to: '/estoque', label: 'Estoque e lotes', icon: Boxes, description: 'Ingredientes, quantidades e validades da sua confeitaria.' },
  { to: '/producao', label: 'Produção', icon: ChefHat, description: 'Organização para cada etapa dos seus doces.' },
  { to: '/encomendas', label: 'Encomendas', icon: ShoppingBag, description: 'Cada pedido especial, do primeiro contato à entrega.' },
  { to: '/vendas', label: 'Vendas', icon: ReceiptText, description: 'As vendas que fazem o seu negócio crescer.' },
  { to: '/financeiro', label: 'Financeiro', icon: Wallet, description: 'Receitas, custos e despesas da sua confeitaria.' },
  { to: '/relatorios', label: 'Relatórios e metas', icon: ChartNoAxesCombined, description: 'Um olhar sobre os resultados e os próximos passos.' },
  { to: '/configuracoes', label: 'Configurações', icon: Settings, description: 'Os detalhes do seu negócio e da sua conta.' },
] as const;
export function pageHead(title: string, description: string) {
  return { meta: [{ title: `${title} | Doce da Tina — Sistema de Gestão` }, { name: 'description', content: description }, { property: 'og:title', content: `${title} | Doce da Tina` }, { property: 'og:description', content: description }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary_large_image' }] };
}
