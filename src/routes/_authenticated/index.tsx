import { createFileRoute } from '@tanstack/react-router';
import { Dashboard } from '@/components/management/dashboard';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/')({ head: () => pageHead('Dashboard', 'Visão geral da Doce da Tina: faturamento, metas, encomendas, produção e alertas da sua confeitaria artesanal.'), component: Dashboard });
