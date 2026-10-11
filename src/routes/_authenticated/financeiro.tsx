import { createFileRoute } from '@tanstack/react-router';
import { ModulePage } from '@/components/management/module-page';
import { pageHead } from '@/components/management/navigation';
export const Route = createFileRoute('/_authenticated/financeiro')({ head: () => pageHead('Financeiro', 'Receitas, custos e despesas da Doce da Tina.'), component: Page });
function Page() {return <ModulePage section="/financeiro"/>;}
