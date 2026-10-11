import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/relatorios')({ head: () => pageHead('Relatórios e metas', 'Resultados e metas de faturamento da sua confeitaria.'), component: Page });
function Page() {return <ModulePage section="/relatorios"/>;}
